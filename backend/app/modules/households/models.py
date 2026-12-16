from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Perfil(Base):
    """Extensão 1:1 do usuário autenticado no Supabase Auth (auth.users)."""

    __tablename__ = "perfis"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    nome_exibicao: Mapped[str] = mapped_column(String(100), nullable=False)
    url_avatar: Mapped[str | None] = mapped_column(Text, nullable=True)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=lambda: datetime.now(UTC),
    )


class Familia(Base):
    """Grupo familiar compartilhado (Household - RN01)."""

    __tablename__ = "familias"
    __table_args__ = (Index("idx_familias_criado_por", "criado_por"),)

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    nome: Mapped[str] = mapped_column(String(100), nullable=False)
    criado_por: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="RESTRICT"),
        nullable=False,
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=lambda: datetime.now(UTC),
    )


class MembroFamilia(Base):
    """Associação N:N entre usuários e famílias (RN01, RN02)."""

    __tablename__ = "membros_familia"
    __table_args__ = (
        Index("idx_membros_familia_usuario_id", "usuario_id", "familia_id"),
    )

    familia_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("familias.id", ondelete="CASCADE"),
        primary_key=True,
    )
    usuario_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="CASCADE"),
        primary_key=True,
    )
    entrou_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ConviteFamilia(Base):
    """Códigos de convite para ingresso em uma família (RN01, RF02)."""

    __tablename__ = "convites_familia"
    __table_args__ = (
        UniqueConstraint("codigo", name="convites_familia_codigo_key"),
        Index("idx_convites_familia_familia_id", "familia_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    familia_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("familias.id", ondelete="CASCADE"),
        nullable=False,
    )
    codigo: Mapped[str] = mapped_column(String(16), nullable=False)
    criado_por: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="CASCADE"),
        nullable=False,
    )
    expira_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revogado_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
