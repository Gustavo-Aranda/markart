from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _clean_text(value: str, field_label: str) -> str:
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError(f"{field_label} não pode ficar em branco.")
    return cleaned


class ProdutoSugestaoResponse(BaseModel):
    id: UUID
    nome: str
    categoria_padrao_id: int
    categoria_padrao_nome: str
    unidade_padrao_codigo: str


class ItemCreate(BaseModel):
    nome: str = Field(..., min_length=1, max_length=120)
    quantidade: Decimal = Field(default=Decimal("1"), gt=0)
    unidade_codigo: str | None = Field(default=None, min_length=1, max_length=10)
    categoria_id: int | None = Field(default=None, ge=1)
    observacao: str | None = Field(default=None, max_length=200)
    forcar_novo: bool = False

    @field_validator("nome")
    @classmethod
    def validate_nome(cls, value: str) -> str:
        return _clean_text(value, "O nome do item")

    @field_validator("observacao")
    @classmethod
    def validate_observacao(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.split())
        return cleaned or None


class ItemUpdate(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=120)
    quantidade: Decimal | None = Field(default=None, gt=0)
    unidade_codigo: str | None = Field(default=None, min_length=1, max_length=10)
    categoria_id: int | None = Field(default=None, ge=1)
    observacao: str | None = Field(default=None, max_length=200)

    @field_validator("nome")
    @classmethod
    def validate_nome(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_text(value, "O nome do item")

    @field_validator("observacao")
    @classmethod
    def validate_observacao(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.split())
        return cleaned or None


class ItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    lista_id: UUID
    produto_id: UUID
    produto_nome: str
    categoria_id: int
    categoria_nome: str
    categoria_ordem: int
    unidade_codigo: str
    quantidade: float
    observacao: str | None = None
    comprado: bool
    ordem_insercao: int
    adicionado_por: UUID | None = None
    pode_editar: bool = True
    comprado_por: UUID | None = None
    comprado_em: datetime | None = None
    criado_em: datetime
    atualizado_em: datetime


class ItemCheckRequest(BaseModel):
    comprado: bool


class AddItemResultResponse(BaseModel):
    acao_aplicada: Literal["criado", "somado"]
    quantidade_anterior: float | None = None
    quantidade_adicionada: float
    item: ItemResponse
