from datetime import datetime
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.households.models import (
    ConviteFamilia,
    Familia,
    MembroFamilia,
    Perfil,
)


async def list_familias_for_user(db: AsyncSession, usuario_id: UUID) -> list[Familia]:
    stmt = (
        select(Familia)
        .join(MembroFamilia, MembroFamilia.familia_id == Familia.id)
        .where(MembroFamilia.usuario_id == usuario_id)
        .order_by(Familia.criado_em.asc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_familia_by_id(db: AsyncSession, familia_id: UUID) -> Familia | None:
    return await db.get(Familia, familia_id)


async def is_member(db: AsyncSession, familia_id: UUID, usuario_id: UUID) -> bool:
    stmt = select(MembroFamilia.usuario_id).where(
        and_(
            MembroFamilia.familia_id == familia_id,
            MembroFamilia.usuario_id == usuario_id,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def create_familia_with_creator(
    db: AsyncSession, *, nome: str, criado_por: UUID
) -> Familia:
    familia = Familia(nome=nome, criado_por=criado_por)
    db.add(familia)
    await db.flush()

    membro = MembroFamilia(familia_id=familia.id, usuario_id=criado_por)
    db.add(membro)
    await db.commit()
    await db.refresh(familia)
    return familia


async def list_membros_with_perfil(
    db: AsyncSession, familia_id: UUID
) -> list[tuple[MembroFamilia, Perfil]]:
    stmt = (
        select(MembroFamilia, Perfil)
        .join(Perfil, Perfil.id == MembroFamilia.usuario_id)
        .where(MembroFamilia.familia_id == familia_id)
        .order_by(MembroFamilia.entrou_em.asc())
    )
    result = await db.execute(stmt)
    return list(result.tuples().all())


async def list_active_convites(
    db: AsyncSession, familia_id: UUID, now: datetime
) -> list[ConviteFamilia]:
    stmt = (
        select(ConviteFamilia)
        .where(
            and_(
                ConviteFamilia.familia_id == familia_id,
                ConviteFamilia.revogado_em.is_(None),
                or_(
                    ConviteFamilia.expira_em.is_(None),
                    ConviteFamilia.expira_em > now,
                ),
            )
        )
        .order_by(ConviteFamilia.criado_em.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_convite_by_id(
    db: AsyncSession, convite_id: UUID, familia_id: UUID
) -> ConviteFamilia | None:
    stmt = select(ConviteFamilia).where(
        and_(
            ConviteFamilia.id == convite_id,
            ConviteFamilia.familia_id == familia_id,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_convite_by_code(
    db: AsyncSession, codigo: str
) -> ConviteFamilia | None:
    stmt = select(ConviteFamilia).where(ConviteFamilia.codigo == codigo)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def create_convite(
    db: AsyncSession,
    *,
    familia_id: UUID,
    codigo: str,
    criado_por: UUID,
    expira_em: datetime | None,
) -> ConviteFamilia:
    convite = ConviteFamilia(
        familia_id=familia_id,
        codigo=codigo,
        criado_por=criado_por,
        expira_em=expira_em,
    )
    db.add(convite)
    await db.commit()
    await db.refresh(convite)
    return convite


async def revoke_convite(
    db: AsyncSession, convite: ConviteFamilia, revoked_at: datetime
) -> None:
    convite.revogado_em = revoked_at
    await db.commit()


async def add_membro(
    db: AsyncSession, *, familia_id: UUID, usuario_id: UUID
) -> MembroFamilia:
    membro = MembroFamilia(familia_id=familia_id, usuario_id=usuario_id)
    db.add(membro)
    await db.commit()
    await db.refresh(membro)
    return membro
