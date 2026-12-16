from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.modules.households import repository as households_repo
from app.modules.households.models import Familia, Perfil
from app.modules.items import repository as items_repo
from app.modules.items.models import Categoria, ItemLista, ProdutoFamilia, UnidadeMedida
from app.modules.lists import repository as lists_repo
from app.modules.lists.models import ListaCompras, StatusLista


class InMemoryItemsStore:
    """Armazenamento em memória para validar catálogo, RN05 e detalhamento de itens."""

    def __init__(self) -> None:
        self.familias: dict = {}
        self.membros: set = set()
        self.listas: dict = {}
        self.produtos: dict = {}
        self.itens: dict = {}
        self.categorias = {
            3: Categoria(id=3, slug="laticinios", nome="Laticínios", ordem_corredor=3),
            7: Categoria(id=7, slug="outros", nome="Outros", ordem_corredor=7),
        }
        self.unidades = {
            "un": UnidadeMedida(codigo="un", nome="Unidade", permite_decimal=False),
            "L": UnidadeMedida(codigo="L", nome="Litro", permite_decimal=True),
        }

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        async def get_familia_by_id(_db, familia_id):
            return self.familias.get(familia_id)

        async def is_member(_db, familia_id, usuario_id):
            return (familia_id, usuario_id) in self.membros

        async def get_lista_with_membership(_db, lista_id, usuario_id):
            lista = self.listas.get(lista_id)
            if not lista:
                return None
            return (lista, (lista.familia_id, usuario_id) in self.membros)

        async def get_default_category_id(_db):
            return 7

        async def get_categoria_by_id(_db, categoria_id):
            return self.categorias.get(categoria_id)

        async def categoria_exists(_db, categoria_id):
            return categoria_id in self.categorias

        async def unidade_exists(_db, codigo):
            return codigo in self.unidades

        async def autocomplete_produtos(_db, familia_id, query, limit=8):
            norm = " ".join(query.split()).lower()
            matches = [
                (p, self.categorias[p.categoria_padrao_id])
                for p in self.produtos.values()
                if p.familia_id == familia_id and norm in p.nome.lower()
            ]
            matches.sort(key=lambda pair: (not pair[0].nome.lower().startswith(norm), pair[0].nome))
            return matches[:limit]

        async def get_produto_by_normalized_name(_db, familia_id, normalized_name):
            for p in self.produtos.values():
                if (
                    p.familia_id == familia_id
                    and " ".join(p.nome.split()).lower() == normalized_name
                ):
                    return p
            return None

        async def get_or_create_produto(
            _db,
            *,
            familia_id,
            nome,
            default_category_id,
            default_unit_code,
            criado_por,
        ):
            normalized = " ".join(nome.split()).lower()
            existing = await get_produto_by_normalized_name(_db, familia_id, normalized)
            if existing is not None:
                return existing
            now = datetime.now(UTC)
            produto = ProdutoFamilia(
                id=uuid4(),
                familia_id=familia_id,
                nome=nome,
                categoria_padrao_id=default_category_id,
                unidade_padrao_codigo=default_unit_code,
                criado_por=criado_por,
                criado_em=now,
                atualizado_em=now,
            )
            self.produtos[produto.id] = produto
            return produto

        async def get_produto_by_id(_db, produto_id):
            return self.produtos.get(produto_id)

        async def list_items_by_lista(_db, lista_id):
            rows = [
                (i, self.produtos[i.produto_id], self.categorias[i.categoria_id])
                for i in self.itens.values()
                if i.lista_id == lista_id
            ]
            rows.sort(
                key=lambda row: (row[0].comprado, row[2].ordem_corredor, row[0].ordem_insercao)
            )
            return rows

        async def get_item_by_id(_db, item_id):
            return self.itens.get(item_id)

        async def get_item_with_details(_db, item_id):
            item = self.itens.get(item_id)
            if not item:
                return None
            return (item, self.produtos[item.produto_id], self.categorias[item.categoria_id])

        async def find_unpurchased_item(_db, lista_id, produto_id):
            matches = [
                i
                for i in self.itens.values()
                if i.lista_id == lista_id
                and i.produto_id == produto_id
                and not i.comprado
            ]
            matches.sort(key=lambda i: i.ordem_insercao)
            return matches[0] if matches else None

        async def create_item(
            _db,
            *,
            lista_id,
            produto_id,
            categoria_id,
            unidade_codigo,
            quantidade,
            observacao,
            adicionado_por,
        ):
            now = datetime.now(UTC)
            ords = [i.ordem_insercao for i in self.itens.values() if i.lista_id == lista_id]
            next_ordem = (max(ords) + 1) if ords else 0
            item = ItemLista(
                id=uuid4(),
                lista_id=lista_id,
                produto_id=produto_id,
                categoria_id=categoria_id,
                unidade_codigo=unidade_codigo,
                quantidade=quantidade,
                observacao=observacao,
                comprado=False,
                ordem_insercao=next_ordem,
                adicionado_por=adicionado_por,
                criado_em=now,
                atualizado_em=now,
            )
            self.itens[item.id] = item
            return item

        async def save_changes(_db):
            return None

        async def delete_item(_db, item):
            self.itens.pop(item.id, None)

        monkeypatch.setattr(households_repo, "get_familia_by_id", get_familia_by_id)
        monkeypatch.setattr(households_repo, "is_member", is_member)
        monkeypatch.setattr(
            lists_repo, "get_lista_with_membership", get_lista_with_membership
        )
        monkeypatch.setattr(items_repo, "get_default_category_id", get_default_category_id)
        monkeypatch.setattr(items_repo, "get_categoria_by_id", get_categoria_by_id)
        monkeypatch.setattr(items_repo, "categoria_exists", categoria_exists)
        monkeypatch.setattr(items_repo, "unidade_exists", unidade_exists)
        monkeypatch.setattr(items_repo, "autocomplete_produtos", autocomplete_produtos)
        monkeypatch.setattr(items_repo, "get_or_create_produto", get_or_create_produto)
        monkeypatch.setattr(items_repo, "get_produto_by_id", get_produto_by_id)
        monkeypatch.setattr(items_repo, "list_items_by_lista", list_items_by_lista)
        monkeypatch.setattr(items_repo, "get_item_by_id", get_item_by_id)
        monkeypatch.setattr(items_repo, "get_item_with_details", get_item_with_details)
        monkeypatch.setattr(items_repo, "find_unpurchased_item", find_unpurchased_item)
        monkeypatch.setattr(items_repo, "create_item", create_item)
        monkeypatch.setattr(items_repo, "save_changes", save_changes)
        monkeypatch.setattr(items_repo, "delete_item", delete_item)


@pytest.mark.asyncio
async def test_items_fast_add_rn05_merge_autocomplete_and_edit(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    store = InMemoryItemsStore()
    store.install(monkeypatch)

    now = datetime.now(UTC)
    ana = Perfil(
        id=uuid4(),
        nome_exibicao="Ana",
        url_avatar=None,
        criado_em=now,
        atualizado_em=now,
    )
    bruno = Perfil(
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
    familia = Familia(
        id=uuid4(),
        nome="Casa",
        criado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    lista = ListaCompras(
        id=uuid4(),
        familia_id=familia.id,
        criado_por=ana.id,
        titulo="Mercado",
        status=StatusLista.ATIVA,
        criado_em=now,
        atualizado_em=now,
    )
    store.familias[familia.id] = familia
    store.membros.add((familia.id, ana.id))
    store.membros.add((familia.id, bruno.id))
    store.listas[lista.id] = lista

    active_user = {"current": ana}
    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: active_user["current"]

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            # 1. Adição rápida (RF06)
            r1 = await client.post(
                f"/api/lists/{lista.id}/items",
                json={"nome": "Leite Integral"},
            )
            assert r1.status_code == 201
            d1 = r1.json()
            assert d1["acao_aplicada"] == "criado"
            assert d1["item"]["quantidade"] == 1.0
            assert d1["item"]["categoria_nome"] == "Outros"
            item_id = d1["item"]["id"]

            # 2. Outro membro adiciona mesmo produto com grafia diferente -> soma RN05
            active_user["current"] = bruno
            r2 = await client.post(
                f"/api/lists/{lista.id}/items",
                json={"nome": "  leite   integral ", "quantidade": 2},
            )
            assert r2.status_code == 201
            d2 = r2.json()
            assert d2["acao_aplicada"] == "somado"
            assert d2["quantidade_anterior"] == 1.0
            assert d2["quantidade_adicionada"] == 2.0
            assert d2["item"]["quantidade"] == 3.0

            # 3. Forçar linha separada (botão "Manter separado" do Toast)
            r3 = await client.post(
                f"/api/lists/{lista.id}/items",
                json={"nome": "Leite Integral", "quantidade": 1, "forcar_novo": True},
            )
            assert r3.status_code == 201
            assert r3.json()["acao_aplicada"] == "criado"
            second_item_id = r3.json()["item"]["id"]

            # 4. Bruno NÃO é criador da lista e NÃO adicionou item_id -> 403 ao editar/excluir
            bruno_patch_forbidden = await client.patch(
                f"/api/items/{item_id}",
                json={"observacao": "Tentativa Bruno"},
            )
            assert bruno_patch_forbidden.status_code == 403

            bruno_del_forbidden = await client.delete(f"/api/items/{item_id}")
            assert bruno_del_forbidden.status_code == 403

            # Mas Bruno PODE editar o item que ele mesmo adicionou (second_item_id)
            bruno_patch_own = await client.patch(
                f"/api/items/{second_item_id}",
                json={"observacao": "Adicionado pelo Bruno"},
            )
            assert bruno_patch_own.status_code == 200
            assert bruno_patch_own.json()["pode_editar"] is True

            # 5. Ana (criadora da lista) pode editar qualquer item (RF07)
            active_user["current"] = ana
            patched = await client.patch(
                f"/api/items/{item_id}",
                json={
                    "categoria_id": 3,
                    "unidade_codigo": "L",
                    "observacao": "Desnatado",
                },
            )
            assert patched.status_code == 200
            assert patched.json()["categoria_nome"] == "Laticínios"
            assert patched.json()["unidade_codigo"] == "L"
            assert patched.json()["observacao"] == "Desnatado"

            # 6. Autocompletar inteligente (RF08) retorna padrão aprendido
            auto = await client.get(
                f"/api/households/{familia.id}/products/autocomplete?q=lei"
            )
            assert auto.status_code == 200
            suggestions = auto.json()
            assert len(suggestions) == 1
            assert suggestions[0]["nome"] == "Leite Integral"
            assert suggestions[0]["categoria_padrao_id"] == 3
            assert suggestions[0]["unidade_padrao_codigo"] == "L"

            # 7. Estranho não pode ver nem alterar itens (RNF07)
            active_user["current"] = estranho
            forbidden = await client.get(f"/api/lists/{lista.id}/items")
            assert forbidden.status_code == 403

            # 8. Bruno pode excluir o próprio item; Ana (criadora) também poderia
            active_user["current"] = bruno
            deleted = await client.delete(f"/api/items/{second_item_id}")
            assert deleted.status_code == 204
    finally:
        app.dependency_overrides.clear()
