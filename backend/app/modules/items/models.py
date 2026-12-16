from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Categoria(Base):
    """Tabela de domínio de corredores/categorias do mercado (RF07, RF09)."""

    __tablename__ = "categorias"
    __table_args__ = (
        UniqueConstraint("slug", name="categorias_slug_key"),
        UniqueConstraint("nome", name="categorias_nome_key"),
        UniqueConstraint("ordem_corredor", name="categorias_ordem_corredor_key"),
    )

    id: Mapped[int] = mapped_column(SmallInteger, Identity(), primary_key=True)
    slug: Mapped[str] = mapped_column(String(32), nullable=False)
    nome: Mapped[str] = mapped_column(String(50), nullable=False)
    ordem_corredor: Mapped[int] = mapped_column(SmallInteger, nullable=False)


class UnidadeMedida(Base):
    """Tabela de domínio de unidades de medida (RF07: un, kg, g, L, ml, pct)."""

    __tablename__ = "unidades_medida"
    __table_args__ = (UniqueConstraint("nome", name="unidades_medida_nome_key"),)

    codigo: Mapped[str] = mapped_column(String(10), primary_key=True)
    nome: Mapped[str] = mapped_column(String(40), nullable=False)
    permite_decimal: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )


class ProdutoFamilia(Base):
    """Catálogo normalizado de produtos da família para autocompletar (RF08, RN05)."""

    __tablename__ = "produtos_familia"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    familia_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("familias.id", ondelete="CASCADE"),
        nullable=False,
    )
    nome: Mapped[str] = mapped_column(String(120), nullable=False)
    categoria_padrao_id: Mapped[int] = mapped_column(
        SmallInteger,
        ForeignKey("categorias.id", ondelete="RESTRICT"),
        nullable=False,
    )
    unidade_padrao_codigo: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("unidades_medida.codigo", ondelete="RESTRICT"),
        nullable=False,
        default="un",
        server_default="un",
    )
    criado_por: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="SET NULL"),
        nullable=True,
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

    __table_args__ = (
        Index(
            "uq_produtos_familia_nome",
            "familia_id",
            func.lower(func.btrim(nome)),
            unique=True,
        ),
        Index(
            "idx_produtos_familia_nome_trgm",
            text("lower(nome) gin_trgm_ops"),
            postgresql_using="gin",
        ),
    )


class ItemLista(Base):
    """Item pertencente a uma lista de compras (RF06-RF10, RN05-RN07)."""

    __tablename__ = "itens_lista"
    __table_args__ = (
        CheckConstraint("quantidade > 0", name="quantidade_positiva"),
        CheckConstraint("ordem_insercao >= 0", name="ordem_nao_negativa"),
        Index(
            "idx_itens_lista_ordenacao",
            "lista_id",
            "comprado",
            "categoria_id",
            "ordem_insercao",
        ),
        Index("idx_itens_lista_produto_id", "produto_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    lista_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("listas_compras.id", ondelete="CASCADE"),
        nullable=False,
    )
    produto_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("produtos_familia.id", ondelete="RESTRICT"),
        nullable=False,
    )
    categoria_id: Mapped[int] = mapped_column(
        SmallInteger,
        ForeignKey("categorias.id", ondelete="RESTRICT"),
        nullable=False,
    )
    unidade_codigo: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("unidades_medida.codigo", ondelete="RESTRICT"),
        nullable=False,
        default="un",
        server_default="un",
    )
    quantidade: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), nullable=False, default=Decimal("1"), server_default="1"
    )
    observacao: Mapped[str | None] = mapped_column(String(200), nullable=True)
    comprado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    ordem_insercao: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    adicionado_por: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="SET NULL"),
        nullable=True,
    )
    comprado_por: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("perfis.id", ondelete="SET NULL"),
        nullable=True,
    )
    comprado_em: Mapped[datetime | None] = mapped_column(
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
