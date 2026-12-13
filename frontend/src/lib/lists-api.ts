import { apiFetch } from "@/lib/api-client";

export type StatusLista = "ativa" | "em_andamento" | "concluida";

export interface Categoria {
  id: number;
  slug: string;
  nome: string;
  ordem_corredor: number;
}

export interface UnidadeMedida {
  codigo: string;
  nome: string;
  permite_decimal: boolean;
}

export interface ListaCompras {
  id: string;
  familia_id: string;
  criado_por: string;
  criado_por_nome: string;
  sou_criador: boolean;
  titulo: string;
  status: StatusLista;
  data_prevista: string | null;
  lista_origem_id: string | null;
  total_itens: number;
  itens_comprados: number;
  iniciada_em: string | null;
  concluida_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export function formatPlannedDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function fetchCategories(token: string) {
  return apiFetch<Categoria[]>("/categories", { token });
}

export function fetchUnits(token: string) {
  return apiFetch<UnidadeMedida[]>("/units", { token });
}

export function fetchHouseholdLists(
  token: string,
  familiaId: string,
  status?: StatusLista,
) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch<ListaCompras[]>(`/households/${familiaId}/lists${query}`, {
    token,
  });
}

export function fetchListDetail(token: string, listaId: string) {
  return apiFetch<ListaCompras>(`/lists/${listaId}`, { token });
}

export function createList(
  token: string,
  familiaId: string,
  payload: { titulo: string; data_prevista: string | null },
) {
  return apiFetch<ListaCompras>(`/households/${familiaId}/lists`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function updateList(
  token: string,
  listaId: string,
  payload: { titulo?: string; data_prevista?: string | null },
) {
  return apiFetch<ListaCompras>(`/lists/${listaId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function deleteList(token: string, listaId: string) {
  return apiFetch<void>(`/lists/${listaId}`, {
    method: "DELETE",
    token,
  });
}

export function duplicateList(
  token: string,
  listaId: string,
  payload: { titulo?: string; data_prevista?: string | null },
) {
  return apiFetch<ListaCompras>(`/lists/${listaId}/duplicate`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}
