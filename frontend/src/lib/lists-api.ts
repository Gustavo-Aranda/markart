import { apiFetch } from "@/lib/api-client";
import type { ItemLista } from "@/lib/items-api";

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

export interface ParticipanteCompra {
  usuario_id: string;
  nome_exibicao: string;
  iniciou_compra: boolean;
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
  participantes_compra: ParticipanteCompra[];
  sou_participante_compra: boolean;
  iniciada_em: string | null;
  concluida_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface UltimaConcluidaFaltantes {
  lista_id: string | null;
  lista_titulo: string | null;
  concluida_em: string | null;
  itens: ItemLista[];
}

export interface ListaCompletePayload {
  acao_faltantes: "descartar" | "transferir";
  lista_destino_id?: string | null;
  criar_nova_lista?: boolean;
  novo_titulo?: string | null;
}

export interface ListaCompleteResponse {
  lista: ListaCompras;
  itens_transferidos: number;
  lista_destino_id: string | null;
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

export function fetchLastCompletedMissing(token: string, familiaId: string) {
  return apiFetch<UltimaConcluidaFaltantes>(
    `/households/${familiaId}/lists/last-completed-missing`,
    { token },
  );
}

export function createList(
  token: string,
  familiaId: string,
  payload: {
    titulo: string;
    data_prevista: string | null;
    itens_faltantes_ids?: string[];
  },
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

export function startListShopping(
  token: string,
  listaId: string,
  acompanhantesIds: string[] = [],
) {
  return apiFetch<ListaCompras>(`/lists/${listaId}/start`, {
    method: "POST",
    token,
    body: JSON.stringify({ acompanhantes_ids: acompanhantesIds }),
  });
}

export function completeListShopping(
  token: string,
  listaId: string,
  payload: ListaCompletePayload,
) {
  return apiFetch<ListaCompleteResponse>(`/lists/${listaId}/complete`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}
