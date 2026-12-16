import { apiFetch } from "@/lib/api-client";

export interface ProdutoSugestao {
  id: string;
  nome: string;
  categoria_padrao_id: number;
  categoria_padrao_nome: string;
  unidade_padrao_codigo: string;
}

export interface ItemLista {
  id: string;
  lista_id: string;
  produto_id: string;
  produto_nome: string;
  categoria_id: number;
  categoria_nome: string;
  categoria_ordem: number;
  unidade_codigo: string;
  quantidade: number;
  observacao: string | null;
  comprado: boolean;
  ordem_insercao: number;
  adicionado_por: string | null;
  pode_editar: boolean;
  comprado_por: string | null;
  comprado_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface AddItemResult {
  acao_aplicada: "criado" | "somado";
  quantidade_anterior: number | null;
  quantidade_adicionada: number;
  item: ItemLista;
}

export function formatQuantity(quantidade: number, unidade: string): string {
  const formatted = Number.isInteger(quantidade)
    ? String(quantidade)
    : Number(quantidade.toFixed(3)).toString();
  return `${formatted} ${unidade}`;
}

export function fetchListItems(token: string, listaId: string) {
  return apiFetch<ItemLista[]>(`/lists/${listaId}/items`, { token });
}

export function autocompleteProducts(
  token: string,
  familiaId: string,
  query: string,
) {
  return apiFetch<ProdutoSugestao[]>(
    `/households/${familiaId}/products/autocomplete?q=${encodeURIComponent(query)}`,
    { token },
  );
}

export function addItemToList(
  token: string,
  listaId: string,
  payload: {
    nome: string;
    quantidade?: number;
    unidade_codigo?: string;
    categoria_id?: number;
    observacao?: string | null;
    forcar_novo?: boolean;
  },
) {
  return apiFetch<AddItemResult>(`/lists/${listaId}/items`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function updateListItem(
  token: string,
  itemId: string,
  payload: {
    nome?: string;
    quantidade?: number;
    unidade_codigo?: string;
    categoria_id?: number;
    observacao?: string | null;
  },
) {
  return apiFetch<ItemLista>(`/items/${itemId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function deleteListItem(token: string, itemId: string) {
  return apiFetch<void>(`/items/${itemId}`, {
    method: "DELETE",
    token,
  });
}

export function checkListItem(
  token: string,
  itemId: string,
  comprado: boolean,
) {
  return apiFetch<ItemLista>(`/items/${itemId}/check`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ comprado }),
  });
}
