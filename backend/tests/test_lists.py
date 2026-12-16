from datetime import UTC, date, datetime
from decimal import Decimal
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.modules.households import repository as households_repo
from app.modules.households.models import Familia, MembroFamilia, Perfil
from app.modules.items.models import Categoria, ItemLista, UnidadeMedida
from app.modules.lists import repository as lists_repo
from app.modules.lists.models import ListaCompras, StatusLista


class InMemoryListsStore:
    """Armazenamento em memória para validar regras de listas e permissões."""

    def __init__(self) -> None:
        self.perfis: dict = {}
        self.familias: dict = {}
        self.membros: set = set()
        self.listas: dict = {}
        self.itens: dict = {}  # item_id -> ItemLista
        self.categorias = [
            Categoria(id=1, slug="hortifruti", nome="Hortifruti", ordem_corredor=1),
            Categoria(id=7, slug="outros", nome="Outros", ordem_corredor=7),
        ]
        self.unidades = [
            UnidadeMedida(codigo="un", nome="Unidade", permite_decimal=False),
            UnidadeMedida(codigo="kg", nome="Quilograma", permite_decimal=True),
        ]

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        async def get_familia_by_id(_db, familia_id):
            return self.familias.get(familia_id)

        async def is_member(_db, familia_id, usuario_id):
            return (familia_id, usuario_id) in self.membros

        async def list_categorias(_db):
            return self.categorias

        async def list_unidades(_db):
            return self.unidades

        async def list_listas_by_familia(_db, familia_id, status_filter=None):
            rows = []
            for lista in self.listas.values():
                if lista.familia_id != familia_id:
                    continue
                if status_filter is not None and lista.status != status_filter:
                    continue
                itens = [i for i in self.itens.values() if i.lista_id == lista.id]
                comprados = sum(1 for i in itens if i.comprado)
                criador_nome = self.perfis[lista.criado_por].nome_exibicao
                rows.append((lista, criador_nome, len(itens), comprados))
            return rows

        async def get_lista_by_id(_db, lista_id):
            return self.listas.get(lista_id)

        async def get_lista_with_membership(_db, lista_id, usuario_id):
            lista = self.listas.get(lista_id)
            if not lista:
                return None
            return (lista, (lista.familia_id, usuario_id) in self.membros)

        async def get_lista_with_stats(_db, lista_id):
            lista = self.listas.get(lista_id)
            if not lista:
                return None
            itens = [i for i in self.itens.values() if i.lista_id == lista.id]
            comprados = sum(1 for i in itens if i.comprado)
            criador_nome = self.perfis[lista.criado_por].nome_exibicao
            return (lista, criador_nome, len(itens), comprados)

        async def create_lista(_db, *, familia_id, criado_por, titulo, data_prevista):
            now = datetime.now(UTC)
            lista = ListaCompras(
                id=uuid4(),
                familia_id=familia_id,
                criado_por=criado_por,
                titulo=titulo,
                status=StatusLista.ATIVA,
                data_prevista=data_prevista,
                criado_em=now,
                atualizado_em=now,
            )
            self.listas[lista.id] = lista
            return lista

        async def save_lista(_db, lista):
            lista.atualizado_em = datetime.now(UTC)
            self.listas[lista.id] = lista
            return lista

        async def delete_lista(_db, lista):
            self.listas.pop(lista.id, None)
            for item_id in [
                iid for iid, item in self.itens.items() if item.lista_id == lista.id
            ]:
                self.itens.pop(item_id, None)

        async def duplicate_lista(
            _db, *, source_lista, criado_por, titulo, data_prevista
        ):
            now = datetime.now(UTC)
            nova = ListaCompras(
                id=uuid4(),
                familia_id=source_lista.familia_id,
                criado_por=criado_por,
                titulo=titulo,
                status=StatusLista.ATIVA,
                data_prevista=data_prevista,
                lista_origem_id=source_lista.id,
                criado_em=now,
                atualizado_em=now,
            )
            self.listas[nova.id] = nova
            source_items = [
                i for i in self.itens.values() if i.lista_id == source_lista.id
            ]
            for item in source_items:
                clone = ItemLista(
                    id=uuid4(),
                    lista_id=nova.id,
                    produto_id=item.produto_id,
                    categoria_id=item.categoria_id,
                    unidade_codigo=item.unidade_codigo,
                    quantidade=item.quantidade,
                    observacao=item.observacao,
                    comprado=False,
                    ordem_insercao=item.ordem_insercao,
                    adicionado_por=criado_por,
                    comprado_por=None,
                    comprado_em=None,
                    criado_em=now,
                    atualizado_em=now,
                )
                self.itens[clone.id] = clone
            return nova, len(source_items)

        async def list_participantes_by_lista_ids(_db, lista_ids):
            return {}

        monkeypatch.setattr(households_repo, "get_familia_by_id", get_familia_by_id)
        monkeypatch.setattr(households_repo, "is_member", is_member)
        monkeypatch.setattr(lists_repo, "list_categorias", list_categorias)
        monkeypatch.setattr(lists_repo, "list_unidades", list_unidades)
        monkeypatch.setattr(lists_repo, "list_listas_by_familia", list_listas_by_familia)
        monkeypatch.setattr(lists_repo, "get_lista_by_id", get_lista_by_id)
        monkeypatch.setattr(
            lists_repo, "get_lista_with_membership", get_lista_with_membership
        )
        monkeypatch.setattr(lists_repo, "get_lista_with_stats", get_lista_with_stats)
        monkeypatch.setattr(lists_repo, "create_lista", create_lista)
        monkeypatch.setattr(lists_repo, "save_lista", save_lista)
        monkeypatch.setattr(lists_repo, "delete_lista", delete_lista)
        monkeypatch.setattr(lists_repo, "duplicate_lista", duplicate_lista)
        monkeypatch.setattr(
            lists_repo,
            "list_participantes_by_lista_ids",
            list_participantes_by_lista_ids,
        )


@pytest.mark.asyncio
async def test_lists_crud_permissions_readonly_completed_and_duplicate(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    store = InMemoryListsStore()
    store.install(monkeypatch)

    now = datetime.now(UTC)
    criadora = Perfil(
        id=uuid4(),
        nome_exibicao="Ana",
        url_avatar=None,
        criado_em=now,
        atualizado_em=now,
    )
    outro_membro = Perfil(
        id=uuid4(),
        nome_exibicao="Bruno",
        url_avatar=None,
        criado_em=now,
        atualizado_em=now,
    )
    estranho = Perfil(
        id=uuid4(),
        nome_exibicao="Carlos",
        url_avatar=None,
        criado_em=now,
        atualizado_em=now,
    )
    store.perfis[criadora.id] = criadora
    store.perfis[outro_membro.id] = outro_membro
    store.perfis[estranho.id] = estranho

    familia = Familia(
        id=uuid4(),
        nome="Casa",
        criado_por=criadora.id,
        criado_em=now,
        atualizado_em=now,
    )
    store.familias[familia.id] = familia
    store.membros.add((familia.id, criadora.id))
    store.membros.add((familia.id, outro_membro.id))

    active_user = {"current": criadora}
    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: active_user["current"]

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            # 1. Categorias e unidades
            cats = await client.get("/api/categories")
            assert cats.status_code == 200
            assert len(cats.json()) == 2

            units = await client.get("/api/units")
            assert units.status_code == 200
            assert len(units.json()) == 2

            # 2. Criadora cria lista com data prevista
            created = await client.post(
                f"/api/households/{familia.id}/lists",
                json={"titulo": "Compras do Mês", "data_prevista": "2026-12-20"},
            )
            assert created.status_code == 201
            lista_id = created.json()["id"]
            assert created.json()["status"] == "ativa"
            assert created.json()["sou_criador"] is True

            # 3. Outro membro pode renomear e limpar data_prevista (RN02 + RN04)
            active_user["current"] = outro_membro
            patched = await client.patch(
                f"/api/lists/{lista_id}",
                json={"titulo": "Faltando em Casa", "data_prevista": None},
            )
            assert patched.status_code == 200
            assert patched.json()["titulo"] == "Faltando em Casa"
            assert patched.json()["data_prevista"] is None
            assert patched.json()["sou_criador"] is False

            # 4. Outro membro NÃO pode excluir lista criada por Ana (RN02)
            del_forbidden = await client.delete(f"/api/lists/{lista_id}")
            assert del_forbidden.status_code == 403

            # 5. Estranho não acessa listas da família (RNF07)
            active_user["current"] = estranho
            list_forbidden = await client.get(f"/api/households/{familia.id}/lists")
            assert list_forbidden.status_code == 403

            # 6. Simular lista concluída com 1 item comprado: edição bloqueada, duplicação liberada
            lista_obj = store.listas[created.json()["id"] if False else list(store.listas.keys())[0]]
            lista_obj.status = StatusLista.CONCLUIDA
            lista_obj.concluida_em = now
            item = ItemLista(
                id=uuid4(),
                lista_id=lista_obj.id,
                produto_id=uuid4(),
                categoria_id=1,
                unidade_codigo="kg",
                quantidade=Decimal("2.500"),
                observacao="Madura",
                comprado=True,
                ordem_insercao=0,
                adicionado_por=criadora.id,
                comprado_por=outro_membro.id,
                comprado_em=now,
                criado_em=now,
                atualizado_em=now,
            )
            store.itens[item.id] = item

            active_user["current"] = criadora
            readonly_patch = await client.patch(
                f"/api/lists/{lista_obj.id}",
                json={"titulo": "Tentativa"},
            )
            assert readonly_patch.status_code == 400
            assert readonly_patch.json()["code"] == "list_completed_readonly"

            # Duplicação com título customizado e data prevista (RF04)
            dup = await client.post(
                f"/api/lists/{lista_obj.id}/duplicate",
                json={"titulo": "Feira de Natal", "data_prevista": "2026-12-24"},
            )
            assert dup.status_code == 201
            dup_data = dup.json()
            assert dup_data["titulo"] == "Feira de Natal"
            assert dup_data["status"] == "ativa"
            assert dup_data["lista_origem_id"] == str(lista_obj.id)
            assert dup_data["total_itens"] == 1
            assert dup_data["itens_comprados"] == 0

            # Confirma que item clonado veio com comprado=False
            cloned_items = [
                i for i in store.itens.values() if str(i.lista_id) == dup_data["id"]
            ]
            assert len(cloned_items) == 1
            assert cloned_items[0].comprado is False
            assert cloned_items[0].comprado_por is None
            assert cloned_items[0].comprado_em is None

            # 7. Criadora consegue excluir a lista original (RN02)
            del_ok = await client.delete(f"/api/lists/{lista_obj.id}")
            assert del_ok.status_code == 204
    finally:
        app.dependency_overrides.clear()
