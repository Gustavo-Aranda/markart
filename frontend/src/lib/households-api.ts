import { apiFetch } from "@/lib/api-client";

export interface Perfil {
  id: string;
  nome_exibicao: string;
  url_avatar: string | null;
  criado_em: string;
}

export interface Familia {
  id: string;
  nome: string;
  criado_por: string;
  sou_criador: boolean;
  criado_em: string;
  atualizado_em: string;
}

export interface Membro {
  usuario_id: string;
  nome_exibicao: string;
  url_avatar: string | null;
  entrou_em: string;
  eh_criador: boolean;
}

export interface Convite {
  id: string;
  familia_id: string;
  codigo: string;
  criado_por: string;
  expira_em: string | null;
  criado_em: string;
}

export interface JoinFamiliaResponse {
  familia: Familia;
  ja_era_membro: boolean;
}

export const ACTIVE_HOUSEHOLD_STORAGE_KEY = "markart.activeHouseholdId";

export function sanitizeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  return rawNext;
}

export function fetchMyProfile(token: string) {
  return apiFetch<Perfil>("/me", { token });
}

export function fetchHouseholds(token: string) {
  return apiFetch<Familia[]>("/households", { token });
}

export function createHousehold(token: string, nome: string) {
  return apiFetch<Familia>("/households", {
    method: "POST",
    token,
    body: JSON.stringify({ nome }),
  });
}

export function joinHousehold(token: string, codigo: string) {
  return apiFetch<JoinFamiliaResponse>("/households/join", {
    method: "POST",
    token,
    body: JSON.stringify({ codigo }),
  });
}

export function fetchHouseholdMembers(token: string, familiaId: string) {
  return apiFetch<Membro[]>(`/households/${familiaId}/members`, { token });
}

export function fetchHouseholdInvites(token: string, familiaId: string) {
  return apiFetch<Convite[]>(`/households/${familiaId}/invites`, { token });
}

export function createHouseholdInvite(
  token: string,
  familiaId: string,
  expiraEmDias = 7,
) {
  return apiFetch<Convite>(`/households/${familiaId}/invites`, {
    method: "POST",
    token,
    body: JSON.stringify({ expira_em_dias: expiraEmDias }),
  });
}

export function revokeHouseholdInvite(
  token: string,
  familiaId: string,
  conviteId: string,
) {
  return apiFetch<void>(`/households/${familiaId}/invites/${conviteId}`, {
    method: "DELETE",
    token,
  });
}
