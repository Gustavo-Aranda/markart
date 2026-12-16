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
from app.modules.items.models import Categoria, ItemLista, ProdutoFamilia
from app.modules.lists import repository as lists_repo
from app.modules.lists.models import ListaCompras, ParticipanteCompra, StatusLista


class InMemoryShoppingStore:
    """Store em memória integrado (listas + participantes + itens) da Etapa 5."""

    def __init__(self) -> None:
        self.perfis: dict = {}
        self.familias: dict = {}
        self.membros: set = set()
        self.listas: dict = {}
        self.participantes: dict = {}  # (lista_id, usuario_id) -> ParticipanteCompra
        self.produtos: dict = {}
        self.itens: dict = {}
        self.categorias = {
            3: Categoria(id=3, slug="laticinios", nome="Laticínios", ordem_corredor=3),
            7: Categoria(id=7, slug="outros", nome="Outros", ordem_corredor=7),
        }

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        async def get_familia_by_id(_db, familia_id):
            return self.familias.get(familia_id)

        async def is_member(_db, familia_id, usuario_id):
            return (familia_id, usuario_id) in self.membros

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

        async def is_shopping_participant(_db, lista_id, usuario_id):
            return (lista_id, usuario_id) in self.participantes

        async def list_participantes_by_lista_ids(_db, lista_ids):
            grouped: dict = {}
            for (lid, uid), p in self.participantes.items():
                if lid in lista_ids:
                    nome = self.perfis[uid].nome_exibicao if uid in self.perfis else "Membro"
                    grouped.setdefault(lid, []).append((p, nome))
            return grouped

        async def filter_valid_family_member_ids(_db, familia_id, user_ids):
            return {uid for uid in user_ids if (familia_id, uid) in self.membros}

        async def start_lista_with_participants(
            _db, *, lista, started_at, starter_id, companion_ids
        ):
            lista.status = StatusLista.EM_ANDAMENTO
            lista.iniciada_em = started_at
            self.participantes[(lista.id, starter_id)] = ParticipanteCompra(
                lista_id=lista.id,
                usuario_id=starter_id,
                iniciou_compra=True,
                criado_em=started_at,
            )
            for cid in companion_ids:
                self.participantes[(lista.id, cid)] = ParticipanteCompra(
                    lista_id=lista.id,
                    usuario_id=cid,
                    iniciou_compra=False,
                    criado_em=started_at,
                )

        async def get_last_completed_with_missing_items(_db, familia_id):
            concluidas = [
                l
                for l in self.listas.values()
                if l.familia_id == familia_id and l.status == StatusLista.CONCLUIDA
            ]
            if not concluidas:
                return None
            concluidas.sort(
                key=lambda l: l.concluida_em or l.atualizado_em, reverse=True
            )
            last = concluidas[0]
            rows = [
                (i, self.produtos[i.produto_id], self.categorias[i.categoria_id])
                for i in self.itens.values()
                if i.lista_id == last.id and not i.comprado
            ]
            return (last, rows)

        async def move_missing_items_to_lista(
            _db, *, familia_id, destino_lista_id, item_ids
        ):
            moved = 0
            next_order = (
                max(
                    (
                        i.ordem_insercao
                        for i in self.itens.values()
                        if i.lista_id == destino_lista_id
                    ),
                    default=-1,
                )
                + 1
            )
            for iid in item_ids:
                item = self.itens.get(iid)
                if not item or item.comprado:
                    continue
                src_lista = self.listas.get(item.lista_id)
                if (
                    not src_lista
                    or src_lista.familia_id != familia_id
                    or src_lista.status != StatusLista.CONCLUIDA
                ):
                    continue
                item.lista_id = destino_lista_id
                item.ordem_insercao = next_order
                next_order += 1
                moved += 1
            return moved

        async def complete_lista_transaction(
            _db,
            *,
            lista,
            concluded_at,
            transfer_to_lista=None,
            create_new_list_title=None,
            criado_por=None,
        ):
            destino = transfer_to_lista
            missing = [
                i
                for i in self.itens.values()
                if i.lista_id == lista.id and not i.comprado
            ]
            moved_count = 0
            if missing and (destino is not None or create_new_list_title is not None):
                if destino is None and create_new_list_title is not None:
                    now = datetime.now(UTC)
                    destino = ListaCompras(
                        id=uuid4(),
                        familia_id=lista.familia_id,
                        criado_por=criado_por or lista.criado_por,
                        titulo=create_new_list_title,
                        status=StatusLista.ATIVA,
                        lista_origem_id=lista.id,
                        criado_em=now,
                        atualizado_em=now,
                    )
                    self.listas[destino.id] = destino

                dest_unpurchased = {
                    i.produto_id: i
                    for i in self.itens.values()
                    if i.lista_id == destino.id and not i.comprado
                }
                next_order = (
                    max(
                        (
                            i.ordem_insercao
                            for i in self.itens.values()
                            if i.lista_id == destino.id
                        ),
                        default=-1,
                    )
                    + 1
                )
                for item in missing:
                    existing_target = dest_unpurchased.get(item.produto_id)
                    if existing_target is not None:
                        existing_target.quantidade = (
                            existing_target.quantidade + item.quantidade
                        )
                        self.itens.pop(item.id, None)
                    else:
                        item.lista_id = destino.id
                        item.ordem_insercao = next_order
                        next_order += 1
                        dest_unpurchased[item.produto_id] = item
                    moved_count += 1

            lista.status = StatusLista.CONCLUIDA
            lista.concluida_em = concluded_at
            return (lista, moved_count, destino.id if destino else None)

        async def get_item_by_id(_db, item_id):
            return self.itens.get(item_id)

        async def get_produto_by_id(_db, produto_id):
            return self.produtos.get(produto_id)

        async def get_categoria_by_id(_db, categoria_id):
            return self.categorias.get(categoria_id)

        async def save_changes(_db):
            return None

        monkeypatch.setattr(households_repo, "get_familia_by_id", get_familia_by_id)
        monkeypatch.setattr(households_repo, "is_member", is_member)
        monkeypatch.setattr(lists_repo, "get_lista_by_id", get_lista_by_id)
        monkeypatch.setattr(
            lists_repo, "get_lista_with_membership", get_lista_with_membership
        )
        monkeypatch.setattr(lists_repo, "get_lista_with_stats", get_lista_with_stats)
        monkeypatch.setattr(lists_repo, "create_lista", create_lista)
        monkeypatch.setattr(lists_repo, "save_lista", save_lista)
        monkeypatch.setattr(
            lists_repo, "is_shopping_participant", is_shopping_participant
        )
        monkeypatch.setattr(
            lists_repo,
            "list_participantes_by_lista_ids",
            list_participantes_by_lista_ids,
        )
        monkeypatch.setattr(
            lists_repo,
            "filter_valid_family_member_ids",
            filter_valid_family_member_ids,
        )
        monkeypatch.setattr(
            lists_repo,
            "start_lista_with_participants",
            start_lista_with_participants,
        )
        monkeypatch.setattr(
            lists_repo,
            "get_last_completed_with_missing_items",
            get_last_completed_with_missing_items,
        )
        monkeypatch.setattr(
            lists_repo, "move_missing_items_to_lista", move_missing_items_to_lista
        )
        monkeypatch.setattr(
            lists_repo, "complete_lista_transaction", complete_lista_transaction
        )
        monkeypatch.setattr(items_repo, "get_item_by_id", get_item_by_id)
        monkeypatch.setattr(items_repo, "get_produto_by_id", get_produto_by_id)
        monkeypatch.setattr(items_repo, "get_categoria_by_id", get_categoria_by_id)
        monkeypatch.setattr(items_repo, "save_changes", save_changes)


@pytest.mark.asyncio
async def test_start_with_companions_participant_permissions_and_complete_transfer(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    store = InMemoryShoppingStore()
    store.install(monkeypatch)

    now = datetime.now(UTC)
    ana = Perfil(id=uuid4(), nome_exibicao="Ana", url_avatar=None, criado_em=now, atualizado_em=now)
    bruno = Perfil(id=uuid4(), nome_exibicao="Bruno", url_avatar=None, criado_em=now, atualizado_em=now)
    clara = Perfil(id=uuid4(), nome_exibicao="Clara", url_avatar=None, criado_em=now, atualizado_em=now)
    store.perfis[ana.id] = ana
    store.perfis[bruno.id] = bruno
    store.perfis[clara.id] = clara

    familia = Familia(id=uuid4(), nome="Casa", criado_por=ana.id, criado_em=now, atualizado_em=now)
    store.familias[familia.id] = familia
    store.membros.add((familia.id, ana.id))
    store.membros.add((familia.id, bruno.id))
    store.membros.add((familia.id, clara.id))

    prod_leite = ProdutoFamilia(
        id=uuid4(),
        familia_id=familia.id,
        nome="Leite",
        categoria_padrao_id=3,
        unidade_padrao_codigo="L",
        criado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    prod_cafe = ProdutoFamilia(
        id=uuid4(),
        familia_id=familia.id,
        nome="Café",
        categoria_padrao_id=7,
        unidade_padrao_codigo="pct",
        criado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    store.produtos[prod_leite.id] = prod_leite
    store.produtos[prod_cafe.id] = prod_cafe

    lista_atual = ListaCompras(
        id=uuid4(),
        familia_id=familia.id,
        criado_por=ana.id,
        titulo="Compra da Semana",
        status=StatusLista.ATIVA,
        criado_em=now,
        atualizado_em=now,
    )
    lista_aberta = ListaCompras(
        id=uuid4(),
        familia_id=familia.id,
        criado_por=bruno.id,
        titulo="Faltando em Casa",
        status=StatusLista.ATIVA,
        criado_em=now,
        atualizado_em=now,
    )
    store.listas[lista_atual.id] = lista_atual
    store.listas[lista_aberta.id] = lista_aberta

    item_leite = ItemLista(
        id=uuid4(),
        lista_id=lista_atual.id,
        produto_id=prod_leite.id,
        categoria_id=3,
        unidade_codigo="L",
        quantidade=Decimal("2"),
        observacao=None,
        comprado=False,
        ordem_insercao=0,
        adicionado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    item_cafe = ItemLista(
        id=uuid4(),
        lista_id=lista_atual.id,
        produto_id=prod_cafe.id,
        categoria_id=7,
        unidade_codigo="pct",
        quantidade=Decimal("1"),
        observacao=None,
        comprado=False,
        ordem_insercao=1,
        adicionado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    item_cafe_destino = ItemLista(
        id=uuid4(),
        lista_id=lista_aberta.id,
        produto_id=prod_cafe.id,
        categoria_id=7,
        unidade_codigo="pct",
        quantidade=Decimal("2"),
        observacao=None,
        comprado=False,
        ordem_insercao=0,
        adicionado_por=bruno.id,
        criado_em=now,
        atualizado_em=now,
    )
    store.itens[item_leite.id] = item_leite
    store.itens[item_cafe.id] = item_cafe
    store.itens[item_cafe_destino.id] = item_cafe_destino

    active_user = {"current": ana}
    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: active_user["current"]

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            # 1. Check bloqueado enquanto lista ainda está Ativa
            early_check = await client.patch(
                f"/api/items/{item_leite.id}/check", json={"comprado": True}
            )
            assert early_check.status_code == 400
            assert early_check.json()["code"] == "list_not_in_progress"

            # 2. Ana inicia Ida ao Mercado convidando Bruno (Clara fica em casa)
            started = await client.post(
                f"/api/lists/{lista_atual.id}/start",
                json={"acompanhantes_ids": [str(bruno.id)]},
            )
            assert started.status_code == 200
            sdata = started.json()
            assert sdata["status"] == "em_andamento"
            assert sdata["sou_participante_compra"] is True
            assert len(sdata["participantes_compra"]) == 2

            # 3. Clara (em casa, não selecionada) NÃO pode marcar check nem finalizar compra
            active_user["current"] = clara
            clara_check = await client.patch(
                f"/api/items/{item_leite.id}/check", json={"comprado": True}
            )
            assert clara_check.status_code == 403

            clara_complete = await client.post(
                f"/api/lists/{lista_atual.id}/complete",
                json={"acao_faltantes": "descartar"},
            )
            assert clara_complete.status_code == 403

            # 4. Ana e Bruno (participantes) fazem check idempotente (RN07)
            active_user["current"] = ana
            chk1 = await client.patch(
                f"/api/items/{item_leite.id}/check", json={"comprado": True}
            )
            assert chk1.status_code == 200
            assert chk1.json()["comprado"] is True
            assert chk1.json()["comprado_por"] == str(ana.id)

            active_user["current"] = bruno
            chk2 = await client.patch(
                f"/api/items/{item_leite.id}/check", json={"comprado": True}
            )
            assert chk2.status_code == 200
            assert chk2.json()["comprado_por"] == str(ana.id)

            # 5. Bruno (acompanhante selecionado) pode finalizar a compra transferindo Café -> soma 3 pct
            completed = await client.post(
                f"/api/lists/{lista_atual.id}/complete",
                json={
                    "acao_faltantes": "transferir",
                    "lista_destino_id": str(lista_aberta.id),
                },
            )
            assert completed.status_code == 200
            cdata = completed.json()
            assert cdata["lista"]["status"] == "concluida"
            assert cdata["itens_transferidos"] == 1
            assert float(store.itens[item_cafe_destino.id].quantidade) == 3.0
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_discard_keeps_unpurchased_and_new_list_pulls_selected_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    store = InMemoryShoppingStore()
    store.install(monkeypatch)

    now = datetime.now(UTC)
    ana = Perfil(id=uuid4(), nome_exibicao="Ana", url_avatar=None, criado_em=now, atualizado_em=now)
    store.perfis[ana.id] = ana
    familia = Familia(id=uuid4(), nome="Casa", criado_por=ana.id, criado_em=now, atualizado_em=now)
    store.familias[familia.id] = familia
    store.membros.add((familia.id, ana.id))

    prod_arroz = ProdutoFamilia(
        id=uuid4(),
        familia_id=familia.id,
        nome="Arroz",
        categoria_padrao_id=7,
        unidade_padrao_codigo="pct",
        criado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    prod_sabao = ProdutoFamilia(
        id=uuid4(),
        familia_id=familia.id,
        nome="Sabão",
        categoria_padrao_id=7,
        unidade_padrao_codigo="un",
        criado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    store.produtos[prod_arroz.id] = prod_arroz
    store.produtos[prod_sabao.id] = prod_sabao

    lista_passada = ListaCompras(
        id=uuid4(),
        familia_id=familia.id,
        criado_por=ana.id,
        titulo="Feira de Sábado",
        status=StatusLista.EM_ANDAMENTO,
        iniciada_em=now,
        criado_em=now,
        atualizado_em=now,
    )
    store.listas[lista_passada.id] = lista_passada
    store.participantes[(lista_passada.id, ana.id)] = ParticipanteCompra(
        lista_id=lista_passada.id,
        usuario_id=ana.id,
        iniciou_compra=True,
        criado_em=now,
    )

    it1 = ItemLista(
        id=uuid4(),
        lista_id=lista_passada.id,
        produto_id=prod_arroz.id,
        categoria_id=7,
        unidade_codigo="pct",
        quantidade=Decimal("1"),
        observacao=None,
        comprado=False,
        ordem_insercao=0,
        adicionado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    it2 = ItemLista(
        id=uuid4(),
        lista_id=lista_passada.id,
        produto_id=prod_sabao.id,
        categoria_id=7,
        unidade_codigo="un",
        quantidade=Decimal("2"),
        observacao=None,
        comprado=False,
        ordem_insercao=1,
        adicionado_por=ana.id,
        criado_em=now,
        atualizado_em=now,
    )
    store.itens[it1.id] = it1
    store.itens[it2.id] = it2

    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: ana

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            comp = await client.post(
                f"/api/lists/{lista_passada.id}/complete",
                json={"acao_faltantes": "descartar"},
            )
            assert comp.status_code == 200
            assert comp.json()["lista"]["status"] == "concluida"
            assert comp.json()["lista"]["total_itens"] == 2

            missing_resp = await client.get(
                f"/api/households/{familia.id}/lists/last-completed-missing"
            )
            assert missing_resp.status_code == 200
            mdata = missing_resp.json()
            assert mdata["lista_titulo"] == "Feira de Sábado"
            assert len(mdata["itens"]) == 2

            nova = await client.post(
                f"/api/households/{familia.id}/lists",
                json={
                    "titulo": "Nova Semana",
                    "itens_faltantes_ids": [str(it1.id)],
                },
            )
            assert nova.status_code == 201
            assert nova.json()["total_itens"] == 1
            assert str(store.itens[it1.id].lista_id) == nova.json()["id"]
            assert store.itens[it2.id].lista_id == lista_passada.id
    finally:
        app.dependency_overrides.clear()
