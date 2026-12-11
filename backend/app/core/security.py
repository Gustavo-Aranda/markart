from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from uuid import UUID

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import UnauthorizedError
from app.modules.households.models import Perfil

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class AuthUser:
    """Identidade extraída e validada do JWT do Supabase Auth."""

    id: UUID
    email: str | None
    nome_exibicao: str
    url_avatar: str | None


@lru_cache(maxsize=4)
def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True)


def _extract_display_name(payload: dict[str, Any], email: str | None) -> str:
    metadata = payload.get("user_metadata")
    if isinstance(metadata, dict):
        for key in ("full_name", "name", "display_name"):
            raw = metadata.get(key)
            if isinstance(raw, str) and raw.strip():
                return raw.strip()[:100]

    if email and "@" in email:
        prefix = email.split("@", 1)[0].strip()
        if prefix:
            return prefix[:100]

    return "Membro"


def _extract_avatar_url(payload: dict[str, Any]) -> str | None:
    metadata = payload.get("user_metadata")
    if isinstance(metadata, dict):
        raw = metadata.get("avatar_url") or metadata.get("picture")
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return None


def decode_supabase_jwt(token: str) -> AuthUser:
    """Valida um JWT do Supabase Auth (HS256 ou assimétrico via JWKS)."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError("Token de autenticação inválido.") from exc

    alg = str(header.get("alg", ""))
    try:
        if alg.startswith("HS"):
            if not settings.supabase_jwt_secret:
                raise UnauthorizedError(
                    "SUPABASE_JWT_SECRET não configurado no servidor."
                )
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=[alg],
                audience="authenticated",
            )
        elif alg in {"RS256", "ES256", "EdDSA"}:
            if not settings.supabase_url:
                raise UnauthorizedError("SUPABASE_URL não configurada no servidor.")
            jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
            signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
            )
        else:
            raise UnauthorizedError("Algoritmo de token não suportado.")
    except UnauthorizedError:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Sessão expirada. Faça login novamente.") from exc
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError("Token de autenticação inválido.") from exc

    sub = payload.get("sub")
    if not isinstance(sub, str):
        raise UnauthorizedError("Token sem identificador de usuário.")

    try:
        user_id = UUID(sub)
    except ValueError as exc:
        raise UnauthorizedError("Identificador de usuário inválido no token.") from exc

    raw_email = payload.get("email")
    email = raw_email.strip() if isinstance(raw_email, str) and raw_email.strip() else None

    return AuthUser(
        id=user_id,
        email=email,
        nome_exibicao=_extract_display_name(payload, email),
        url_avatar=_extract_avatar_url(payload),
    )


async def ensure_perfil_exists(db: AsyncSession, auth_user: AuthUser) -> Perfil:
    """Garante existência do perfil local em public.perfis no primeiro acesso."""
    perfil = await db.get(Perfil, auth_user.id)
    if perfil is not None:
        return perfil

    stmt = (
        pg_insert(Perfil)
        .values(
            id=auth_user.id,
            nome_exibicao=auth_user.nome_exibicao,
            url_avatar=auth_user.url_avatar,
        )
        .on_conflict_do_nothing(index_elements=[Perfil.id])
    )
    await db.execute(stmt)
    await db.commit()

    perfil = await db.get(Perfil, auth_user.id)
    if perfil is None:
        raise UnauthorizedError("Não foi possível inicializar o perfil do usuário.")
    return perfil


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> Perfil:
    """Dependência FastAPI que autentica via Bearer JWT e retorna o Perfil."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Credenciais de autenticação ausentes.")

    auth_user = decode_supabase_jwt(credentials.credentials)
    return await ensure_perfil_exists(db, auth_user)
