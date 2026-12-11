from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import jwt
import pytest

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import UnauthorizedError
from app.core.security import decode_supabase_jwt, get_current_user
from app.main import app
from app.modules.households import repository
from app.modules.households.models import ConviteFamilia, Familia, MembroFamilia, Perfil


def _make_jwt(
    *,
    secret: str = "test-secret-with-at-least-32-bytes-len",
    sub: str | None = None,
    exp_delta: timedelta = timedelta(minutes=15),
    audience: str = "authenticated",
    user_metadata: dict | None = None,
    email: str = "maria@example.com",
) -> str:
    now = datetime.now(UTC)
    payload: dict = {
        "aud": audience,
        "exp": int((now + exp_delta).timestamp()),
        "iat": int(now.timestamp()),
        "email": email,
    }
    if sub is not None:
        payload["sub"] = sub
    if user_metadata is not None:
        payload["user_metadata"] = user_metadata
    return jwt.encode(payload, secret, algorithm="HS256")


class InMemoryHouseholdsStore:
    """Armazenamento em memória para validar service + router sem banco externo."""

    def __init__(self) -> None:
        self.perfis: dict = {}
        self.familias: dict = {}
        self.membros: dict = {}  # (familia_id, usuario_id) -> MembroFamilia
        self.convites: dict = {}  # convite_id -> ConviteFamilia

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        async def list_familias_for_user(_db, usuario_id):
            fam_ids = {
                fid for (fid, uid) in self.membros if uid == usuario_id
            }
            return [f for fid, f in self.familias.items() if fid in fam_ids]

        async def get_familia_by_id(_db, familia_id):
            return self.familias.get(familia_id)

        async def is_member(_db, familia_id, usuario_id):
            return (familia_id, usuario_id) in self.membros

        async def create_familia_with_creator(_db, *, nome, criado_por):
            now = datetime.now(UTC)
            fam = Familia(
                id=uuid4(),
                nome=nome,
                criado_por=criado_por,
                criado_em=now,
                atualizado_em=now,
            )
            self.familias[fam.id] = fam
            self.membros[(fam.id, criado_por)] = MembroFamilia(
                familia_id=fam.id, usuario_id=criado_por, entrou_em=now
            )
            return fam

        async def list_membros_with_perfil(_db, familia_id):
            rows = []
            for (fid, uid), membro in self.membros.items():
                if fid == familia_id and uid in self.perfis:
                    rows.append((membro, self.perfis[uid]))
            return rows

        async def list_active_convites(_db, familia_id, now):
            return [
                c
                for c in self.convites.values()
                if c.familia_id == familia_id
                and c.revogado_em is None
                and (c.expira_em is None or c.expira_em > now)
            ]

        async def get_convite_by_id(_db, convite_id, familia_id):
            convite = self.convites.get(convite_id)
            if convite and convite.familia_id == familia_id:
                return convite
            return None

        async def get_convite_by_code(_db, codigo):
            for c in self.convites.values():
                if c.codigo == codigo:
                    return c
            return None

        async def create_convite(
            _db, *, familia_id, codigo, criado_por, expira_em
        ):
            convite = ConviteFamilia(
                id=uuid4(),
                familia_id=familia_id,
                codigo=codigo,
                criado_por=criado_por,
                expira_em=expira_em,
                revogado_em=None,
                criado_em=datetime.now(UTC),
            )
            self.convites[convite.id] = convite
            return convite

        async def revoke_convite(_db, convite, revoked_at):
            convite.revogado_em = revoked_at

        async def add_membro(_db, *, familia_id, usuario_id):
            membro = MembroFamilia(
                familia_id=familia_id,
                usuario_id=usuario_id,
                entrou_em=datetime.now(UTC),
            )
            self.membros[(familia_id, usuario_id)] = membro
            return membro

        monkeypatch.setattr(repository, "list_familias_for_user", list_familias_for_user)
        monkeypatch.setattr(repository, "get_familia_by_id", get_familia_by_id)
        monkeypatch.setattr(repository, "is_member", is_member)
        monkeypatch.setattr(
            repository, "create_familia_with_creator", create_familia_with_creator
        )
        monkeypatch.setattr(repository, "list_membros_with_perfil", list_membros_with_perfil)
        monkeypatch.setattr(repository, "list_active_convites", list_active_convites)
        monkeypatch.setattr(repository, "get_convite_by_id", get_convite_by_id)
        monkeypatch.setattr(repository, "get_convite_by_code", get_convite_by_code)
        monkeypatch.setattr(repository, "create_convite", create_convite)
        monkeypatch.setattr(repository, "revoke_convite", revoke_convite)
        monkeypatch.setattr(repository, "add_membro", add_membro)


def test_decode_supabase_jwt_hs256_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    secret = "test-secret-with-at-least-32-bytes-len"
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)
    user_id = uuid4()
    token = _make_jwt(
        secret=secret,
        sub=str(user_id),
        user_metadata={"full_name": "Maria Silva", "avatar_url": "https://img/a.png"},
    )

    auth_user = decode_supabase_jwt(token)

    assert auth_user.id == user_id
    assert auth_user.nome_exibicao == "Maria Silva"
    assert auth_user.url_avatar == "https://img/a.png"


def test_decode_supabase_jwt_email_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    secret = "test-secret-with-at-least-32-bytes-len"
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)
    token = _make_jwt(secret=secret, sub=str(uuid4()), email="joao.souza@example.com")

    auth_user = decode_supabase_jwt(token)
    assert auth_user.nome_exibicao == "joao.souza"


def test_decode_supabase_jwt_expired_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    secret = "test-secret-with-at-least-32-bytes-len"
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)
    token = _make_jwt(
        secret=secret, sub=str(uuid4()), exp_delta=timedelta(minutes=-5)
    )

    with pytest.raises(UnauthorizedError):
        decode_supabase_jwt(token)


@pytest.mark.asyncio
async def test_requires_auth_header() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/households")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_household_lifecycle_creator_invites_and_join(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    store = InMemoryHouseholdsStore()
    store.install(monkeypatch)

    criador = Perfil(
        id=uuid4(),
        nome_exibicao="Ana",
        url_avatar=None,
        criado_em=datetime.now(UTC),
        atualizado_em=datetime.now(UTC),
    )
    convidado = Perfil(
        id=uuid4(),
        nome_exibicao="Bruno",
        url_avatar=None,
        criado_em=datetime.now(UTC),
        atualizado_em=datetime.now(UTC),
    )
    estranho = Perfil(
        id=uuid4(),
        nome_exibicao="Carlos",
        url_avatar=None,
        criado_em=datetime.now(UTC),
        atualizado_em=datetime.now(UTC),
    )
    store.perfis[criador.id] = criador
    store.perfis[convidado.id] = convidado
    store.perfis[estranho.id] = estranho

    active_user = {"current": criador}
    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: active_user["current"]

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            # 1. Criador cria família (nome em branco deve falhar com 422)
            bad = await client.post("/api/households", json={"nome": "   "})
            assert bad.status_code == 422

            created = await client.post(
                "/api/households", json={"nome": "  Casa   Silva  "}
            )
            assert created.status_code == 201
            fam = created.json()
            assert fam["nome"] == "Casa Silva"
            assert fam["sou_criador"] is True
            fam_id = fam["id"]

            # 2. Criador gera convite (RN01)
            inv_resp = await client.post(
                f"/api/households/{fam_id}/invites", json={"expira_em_dias": 7}
            )
            assert inv_resp.status_code == 201
            codigo = inv_resp.json()["codigo"]
            convite_id = inv_resp.json()["id"]
            assert len(codigo) == 8

            # 3. Estranho não pode listar membros (RNF07)
            active_user["current"] = estranho
            forbidden_members = await client.get(f"/api/households/{fam_id}/members")
            assert forbidden_members.status_code == 403

            # 4. Convidado entra usando código em minúsculas/espaços
            active_user["current"] = convidado
            join_resp = await client.post(
                "/api/households/join", json={"codigo": f"  {codigo.lower()}  "}
            )
            assert join_resp.status_code == 200
            assert join_resp.json()["ja_era_membro"] is False
            assert join_resp.json()["familia"]["sou_criador"] is False

            # Join repetido é idempotente
            join_again = await client.post(
                "/api/households/join", json={"codigo": codigo}
            )
            assert join_again.status_code == 200
            assert join_again.json()["ja_era_membro"] is True

            # 5. Convidado já pode listar membros, mas NÃO pode gerar nem revogar convite (RN01)
            members_resp = await client.get(f"/api/households/{fam_id}/members")
            assert members_resp.status_code == 200
            assert len(members_resp.json()) == 2

            inv_forbidden = await client.post(
                f"/api/households/{fam_id}/invites", json={}
            )
            assert inv_forbidden.status_code == 403

            rev_forbidden = await client.delete(
                f"/api/households/{fam_id}/invites/{convite_id}"
            )
            assert rev_forbidden.status_code == 403

            # 6. Criador revoga convite e estranho não consegue entrar depois
            active_user["current"] = criador
            rev_ok = await client.delete(
                f"/api/households/{fam_id}/invites/{convite_id}"
            )
            assert rev_ok.status_code == 204

            active_user["current"] = estranho
            join_revoked = await client.post(
                "/api/households/join", json={"codigo": codigo}
            )
            assert join_revoked.status_code == 400
            assert join_revoked.json()["code"] == "invite_revoked"
    finally:
        app.dependency_overrides.clear()
