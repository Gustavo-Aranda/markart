from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.items.schemas import ItemResponse
from app.modules.lists.models import StatusLista


class CategoriaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    nome: str
    ordem_corredor: int


class UnidadeMedidaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    codigo: str
    nome: str
    permite_decimal: bool


def _clean_title(value: str) -> str:
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError("O título do carrinho não pode ficar em branco.")
    return cleaned


class ListaCreate(BaseModel):
    titulo: str = Field(..., min_length=1, max_length=120)
    data_prevista: date | None = None
    itens_faltantes_ids: list[UUID] = Field(default_factory=list)

    @field_validator("titulo")
    @classmethod
    def validate_titulo(cls, value: str) -> str:
        return _clean_title(value)


class ListaUpdate(BaseModel):
    titulo: str | None = Field(default=None, min_length=1, max_length=120)
    data_prevista: date | None = None

    @field_validator("titulo")
    @classmethod
    def validate_titulo(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_title(value)


class ListaDuplicateRequest(BaseModel):
    titulo: str | None = Field(default=None, min_length=1, max_length=120)
    data_prevista: date | None = None

    @field_validator("titulo")
    @classmethod
    def validate_titulo(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_title(value)


class ParticipanteCompraResponse(BaseModel):
    usuario_id: UUID
    nome_exibicao: str
    iniciou_compra: bool


class ListaStartRequest(BaseModel):
    acompanhantes_ids: list[UUID] = Field(default_factory=list)


class ListaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    familia_id: UUID
    criado_por: UUID
    criado_por_nome: str
    sou_criador: bool
    titulo: str
    status: StatusLista
    data_prevista: date | None = None
    lista_origem_id: UUID | None = None
    total_itens: int = 0
    itens_comprados: int = 0
    participantes_compra: list[ParticipanteCompraResponse] = Field(
        default_factory=list
    )
    sou_participante_compra: bool = False
    iniciada_em: datetime | None = None
    concluida_em: datetime | None = None
    criado_em: datetime
    atualizado_em: datetime


class ListaCompleteRequest(BaseModel):
    acao_faltantes: Literal["descartar", "transferir"] = "descartar"
    lista_destino_id: UUID | None = None
    criar_nova_lista: bool = False
    novo_titulo: str | None = Field(default=None, min_length=1, max_length=120)

    @field_validator("novo_titulo")
    @classmethod
    def validate_novo_titulo(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_title(value)


class ListaCompleteResponse(BaseModel):
    lista: ListaResponse
    itens_transferidos: int = 0
    lista_destino_id: UUID | None = None


class UltimaConcluidaFaltantesResponse(BaseModel):
    lista_id: UUID | None = None
    lista_titulo: str | None = None
    concluida_em: datetime | None = None
    itens: list[ItemResponse] = Field(default_factory=list)
