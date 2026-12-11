from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PerfilResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nome_exibicao: str
    url_avatar: str | None = None
    criado_em: datetime


class FamiliaCreate(BaseModel):
    nome: str = Field(..., min_length=1, max_length=100)

    @field_validator("nome")
    @classmethod
    def validate_nome(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("O nome da família não pode ficar em branco.")
        return cleaned


class FamiliaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nome: str
    criado_por: UUID
    sou_criador: bool
    criado_em: datetime
    atualizado_em: datetime


class MembroResponse(BaseModel):
    usuario_id: UUID
    nome_exibicao: str
    url_avatar: str | None = None
    entrou_em: datetime
    eh_criador: bool


class ConviteCreate(BaseModel):
    expira_em_dias: int | None = Field(default=7, ge=1, le=90)


class ConviteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    familia_id: UUID
    codigo: str
    criado_por: UUID
    expira_em: datetime | None = None
    criado_em: datetime


class JoinFamiliaRequest(BaseModel):
    codigo: str = Field(..., min_length=4, max_length=16)

    @field_validator("codigo")
    @classmethod
    def normalize_codigo(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            raise ValueError("Informe o código de convite.")
        return cleaned


class JoinFamiliaResponse(BaseModel):
    familia: FamiliaResponse
    ja_era_membro: bool
