import enum
from datetime import UTC, date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    String,
    desc,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class StatusLista(str, enum.Enum):
    """Ciclo de vida de uma lista de compras (RN03)."""

    ATIVA = "ativa"
    EM_ANDAMENTO = "em_andamento"
    CONCLUIDA = "concluida"


class ListaCompras(Base):
    """Lista de compras / carrinho compartilhado da família (RN02-RN04, RF03-RF05)."""

    __tablename__ = "listas_compras"
    __table_args__ = (
        Index(
            "idx_listas_compras_familia_criado_em",
            "familia_id",
            desc("criado_em"),
        ),
        Index("idx_listas_compras_criado_por", "criado_por"),
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    familia_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("familias.id", ondelete="CASCADE"),
        nullable=False,
    )
    criado_por: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="RESTRICT"),
        nullable=False,
    )
    titulo: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[StatusLista] = mapped_column(
        SAEnum(
            StatusLista,
            name="status_lista",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
        default=StatusLista.ATIVA,
        server_default=StatusLista.ATIVA.value,
    )
    data_prevista: Mapped[date | None] = mapped_column(Date, nullable=True)
    lista_origem_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("listas_compras.id", ondelete="SET NULL"),
        nullable=True,
    )
    iniciada_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    concluida_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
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


class ParticipanteCompra(Base):
    """Membros participantes da Ida ao Mercado de uma lista (3FN)."""

    __tablename__ = "participantes_compra"
    __table_args__ = (
        Index("idx_participantes_compra_usuario_id", "usuario_id", "lista_id"),
    )

    lista_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("listas_compras.id", ondelete="CASCADE"),
        primary_key=True,
    )
    usuario_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="CASCADE"),
        primary_key=True,
    )
    iniciou_compra: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
