"""initial_schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-11 14:20:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    status_lista_enum = postgresql.ENUM(
        "ativa",
        "em_andamento",
        "concluida",
        name="status_lista",
    )

    op.create_table(
        "perfis",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("nome_exibicao", sa.String(length=100), nullable=False),
        sa.Column("url_avatar", sa.Text(), nullable=True),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name="pk_perfis"),
    )

    op.create_table(
        "categorias",
        sa.Column("id", sa.SmallInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("slug", sa.String(length=32), nullable=False),
        sa.Column("nome", sa.String(length=50), nullable=False),
        sa.Column("ordem_corredor", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_categorias"),
        sa.UniqueConstraint("nome", name="categorias_nome_key"),
        sa.UniqueConstraint("ordem_corredor", name="categorias_ordem_corredor_key"),
        sa.UniqueConstraint("slug", name="categorias_slug_key"),
    )

    op.create_table(
        "unidades_medida",
        sa.Column("codigo", sa.String(length=10), nullable=False),
        sa.Column("nome", sa.String(length=40), nullable=False),
        sa.Column(
            "permite_decimal",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("codigo", name="pk_unidades_medida"),
        sa.UniqueConstraint("nome", name="unidades_medida_nome_key"),
    )

    op.create_table(
        "familias",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("nome", sa.String(length=100), nullable=False),
        sa.Column("criado_por", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["criado_por"],
            ["perfis.id"],
            name="fk_familias_criado_por_perfis",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_familias"),
    )
    op.create_index("idx_familias_criado_por", "familias", ["criado_por"], unique=False)

    op.create_table(
        "membros_familia",
        sa.Column("familia_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("usuario_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "entrou_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["familia_id"],
            ["familias.id"],
            name="fk_membros_familia_familia_id_familias",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["perfis.id"],
            name="fk_membros_familia_usuario_id_perfis",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("familia_id", "usuario_id", name="pk_membros_familia"),
    )
    op.create_index(
        "idx_membros_familia_usuario_id",
        "membros_familia",
        ["usuario_id", "familia_id"],
        unique=False,
    )

    op.create_table(
        "convites_familia",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("familia_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("codigo", sa.String(length=16), nullable=False),
        sa.Column("criado_por", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("expira_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revogado_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["criado_por"],
            ["perfis.id"],
            name="fk_convites_familia_criado_por_perfis",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["familia_id"],
            ["familias.id"],
            name="fk_convites_familia_familia_id_familias",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_convites_familia"),
        sa.UniqueConstraint("codigo", name="convites_familia_codigo_key"),
    )
    op.create_index(
        "idx_convites_familia_familia_id",
        "convites_familia",
        ["familia_id"],
        unique=False,
    )

    op.create_table(
        "produtos_familia",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("familia_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("nome", sa.String(length=120), nullable=False),
        sa.Column("categoria_padrao_id", sa.SmallInteger(), nullable=False),
        sa.Column(
            "unidade_padrao_codigo",
            sa.String(length=10),
            server_default="un",
            nullable=False,
        ),
        sa.Column("criado_por", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["categoria_padrao_id"],
            ["categorias.id"],
            name="fk_produtos_familia_categoria_padrao_id_categorias",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["criado_por"],
            ["perfis.id"],
            name="fk_produtos_familia_criado_por_perfis",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["familia_id"],
            ["familias.id"],
            name="fk_produtos_familia_familia_id_familias",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["unidade_padrao_codigo"],
            ["unidades_medida.codigo"],
            name="fk_produtos_familia_unidade_padrao_codigo_unidades_medida",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_produtos_familia"),
    )
    op.create_index(
        "uq_produtos_familia_nome",
        "produtos_familia",
        ["familia_id", sa.literal_column("lower(btrim(nome))")],
        unique=True,
    )
    op.create_index(
        "idx_produtos_familia_nome_trgm",
        "produtos_familia",
        [sa.literal_column("lower(nome) gin_trgm_ops")],
        unique=False,
        postgresql_using="gin",
    )

    op.create_table(
        "listas_compras",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("familia_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("criado_por", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("titulo", sa.String(length=120), nullable=False),
        sa.Column(
            "status",
            status_lista_enum,
            server_default="ativa",
            nullable=False,
        ),
        sa.Column("data_prevista", sa.Date(), nullable=True),
        sa.Column("lista_origem_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("iniciada_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("concluida_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["criado_por"],
            ["perfis.id"],
            name="fk_listas_compras_criado_por_perfis",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["familia_id"],
            ["familias.id"],
            name="fk_listas_compras_familia_id_familias",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["lista_origem_id"],
            ["listas_compras.id"],
            name="fk_listas_compras_lista_origem_id_listas_compras",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_listas_compras"),
    )
    op.create_index(
        "idx_listas_compras_criado_por",
        "listas_compras",
        ["criado_por"],
        unique=False,
    )
    op.create_index(
        "idx_listas_compras_familia_criado_em",
        "listas_compras",
        ["familia_id", sa.literal_column("criado_em DESC")],
        unique=False,
    )

    op.create_table(
        "itens_lista",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("lista_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("produto_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("categoria_id", sa.SmallInteger(), nullable=False),
        sa.Column(
            "unidade_codigo",
            sa.String(length=10),
            server_default="un",
            nullable=False,
        ),
        sa.Column(
            "quantidade",
            sa.Numeric(precision=10, scale=3),
            server_default="1",
            nullable=False,
        ),
        sa.Column("observacao", sa.String(length=200), nullable=True),
        sa.Column(
            "comprado",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "ordem_insercao", sa.Integer(), server_default="0", nullable=False
        ),
        sa.Column("adicionado_por", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("comprado_por", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("comprado_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "atualizado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("ordem_insercao >= 0", name="chk_itens_lista_ordem_nao_negativa"),
        sa.CheckConstraint("quantidade > 0", name="chk_itens_lista_quantidade_positiva"),
        sa.ForeignKeyConstraint(
            ["adicionado_por"],
            ["perfis.id"],
            name="fk_itens_lista_adicionado_por_perfis",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["categoria_id"],
            ["categorias.id"],
            name="fk_itens_lista_categoria_id_categorias",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["comprado_por"],
            ["perfis.id"],
            name="fk_itens_lista_comprado_por_perfis",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["lista_id"],
            ["listas_compras.id"],
            name="fk_itens_lista_lista_id_listas_compras",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["produto_id"],
            ["produtos_familia.id"],
            name="fk_itens_lista_produto_id_produtos_familia",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["unidade_codigo"],
            ["unidades_medida.codigo"],
            name="fk_itens_lista_unidade_codigo_unidades_medida",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_itens_lista"),
    )
    op.create_index(
        "idx_itens_lista_ordenacao",
        "itens_lista",
        ["lista_id", "comprado", "categoria_id", "ordem_insercao"],
        unique=False,
    )
    op.create_index(
        "idx_itens_lista_produto_id", "itens_lista", ["produto_id"], unique=False
    )

    # Carga inicial das tabelas de domínio (MVP)
    op.execute(
        """
        INSERT INTO public.categorias (id, slug, nome, ordem_corredor) VALUES
            (1, 'hortifruti', 'Hortifruti', 1),
            (2, 'acougue',    'Açougue',    2),
            (3, 'laticinios', 'Laticínios', 3),
            (4, 'mercearia',  'Mercearia',  4),
            (5, 'limpeza',    'Limpeza',    5),
            (6, 'higiene',    'Higiene',    6),
            (7, 'outros',     'Outros',     7)
        ON CONFLICT (id) DO NOTHING
        """
    )
    op.execute(
        """
        SELECT setval(
            pg_get_serial_sequence('public.categorias', 'id'),
            COALESCE((SELECT MAX(id) FROM public.categorias), 1)
        )
        """
    )
    op.execute(
        """
        INSERT INTO public.unidades_medida (codigo, nome, permite_decimal) VALUES
            ('un',  'Unidade',    false),
            ('kg',  'Quilograma', true),
            ('g',   'Grama',      true),
            ('L',   'Litro',      true),
            ('ml',  'Mililitro',  true),
            ('pct', 'Pacote',     false)
        ON CONFLICT (codigo) DO NOTHING
        """
    )

    # Bloqueia acesso direto via PostgREST/anon; regras e acesso ficam no FastAPI
    for tabela in (
        "perfis",
        "familias",
        "membros_familia",
        "convites_familia",
        "categorias",
        "unidades_medida",
        "produtos_familia",
        "listas_compras",
        "itens_lista",
    ):
        op.execute(f"ALTER TABLE public.{tabela} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("idx_itens_lista_produto_id", table_name="itens_lista")
    op.drop_index("idx_itens_lista_ordenacao", table_name="itens_lista")
    op.drop_table("itens_lista")

    op.drop_index("idx_listas_compras_familia_criado_em", table_name="listas_compras")
    op.drop_index("idx_listas_compras_criado_por", table_name="listas_compras")
    op.drop_table("listas_compras")

    op.drop_index("idx_produtos_familia_nome_trgm", table_name="produtos_familia")
    op.drop_index("uq_produtos_familia_nome", table_name="produtos_familia")
    op.drop_table("produtos_familia")

    op.drop_index("idx_convites_familia_familia_id", table_name="convites_familia")
    op.drop_table("convites_familia")

    op.drop_index("idx_membros_familia_usuario_id", table_name="membros_familia")
    op.drop_table("membros_familia")

    op.drop_index("idx_familias_criado_por", table_name="familias")
    op.drop_table("familias")

    op.drop_table("unidades_medida")
    op.drop_table("categorias")
    op.drop_table("perfis")

    op.execute("DROP TYPE IF EXISTS public.status_lista")
