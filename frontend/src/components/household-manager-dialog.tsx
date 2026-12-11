"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  Plus,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import {
  createHousehold,
  createHouseholdInvite,
  fetchHouseholdInvites,
  fetchHouseholdMembers,
  joinHousehold,
  revokeHouseholdInvite,
  type Familia,
} from "@/lib/households-api";

interface HouseholdManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  households: Familia[];
  activeHousehold: Familia;
  onSelectHousehold: (familia: Familia) => void;
}

export function HouseholdManagerDialog({
  open,
  onOpenChange,
  token,
  households,
  activeHousehold,
  onSelectHousehold,
}: HouseholdManagerDialogProps) {
  const queryClient = useQueryClient();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newFamilyName, setNewFamilyName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ["household-members", activeHousehold.id],
    queryFn: () => fetchHouseholdMembers(token, activeHousehold.id),
    enabled: open,
  });

  const invitesQuery = useQuery({
    queryKey: ["household-invites", activeHousehold.id],
    queryFn: () => fetchHouseholdInvites(token, activeHousehold.id),
    enabled: open,
  });

  const createInviteMutation = useMutation({
    mutationFn: () => createHouseholdInvite(token, activeHousehold.id, 7),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({
        queryKey: ["household-invites", activeHousehold.id],
      });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível gerar o convite.",
      );
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (conviteId: string) =>
      revokeHouseholdInvite(token, activeHousehold.id, conviteId),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({
        queryKey: ["household-invites", activeHousehold.id],
      });
    },
  });

  const createFamilyMutation = useMutation({
    mutationFn: (nome: string) => createHousehold(token, nome),
    onSuccess: async (familia) => {
      setNewFamilyName("");
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["households"] });
      onSelectHousehold(familia);
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível criar a família.",
      );
    },
  });

  const joinFamilyMutation = useMutation({
    mutationFn: (codigo: string) => joinHousehold(token, codigo),
    onSuccess: async (res) => {
      setJoinCode("");
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["households"] });
      onSelectHousehold(res.familia);
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.message : "Código de convite inválido.",
      );
    },
  });

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setActionError("Não foi possível copiar para a área de transferência.");
    }
  }

  function handleCreateFamily(e: FormEvent) {
    e.preventDefault();
    const cleaned = newFamilyName.trim();
    if (!cleaned) return;
    createFamilyMutation.mutate(cleaned);
  }

  function handleJoinFamily(e: FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    joinFamilyMutation.mutate(cleaned);
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            {activeHousehold.nome}
          </DialogTitle>
          <DialogDescription>
            Gerencie membros, convites compartilháveis ou alterne entre suas
            famílias.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {actionError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              {actionError}
            </div>
          )}

          {households.length > 1 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Alternar família ativa
              </h3>
              <div className="flex flex-wrap gap-2">
                {households.map((fam) => {
                  const isActive = fam.id === activeHousehold.id;
                  return (
                    <Button
                      key={fam.id}
                      type="button"
                      size="sm"
                      variant={isActive ? "default" : "outline"}
                      className="min-h-10"
                      onClick={() => {
                        onSelectHousehold(fam);
                        onOpenChange(false);
                      }}
                    >
                      {fam.nome}
                    </Button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Membros ({membersQuery.data?.length ?? "..."})
            </h3>
            {membersQuery.isLoading ? (
              <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Carregando membros...</span>
              </div>
            ) : (
              <ul className="divide-y rounded-lg border">
                {membersQuery.data?.map((membro) => (
                  <li
                    key={membro.usuario_id}
                    className="flex items-center justify-between px-3 py-2.5 text-sm"
                  >
                    <span className="font-medium">{membro.nome_exibicao}</span>
                    {membro.eh_criador && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        <Crown className="h-3 w-3" />
                        Criador
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Convites ativos
              </h3>
              {activeHousehold.sou_criador && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-10 gap-1.5"
                  onClick={() => createInviteMutation.mutate()}
                  disabled={createInviteMutation.isPending}
                >
                  {createInviteMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Gerar convite
                </Button>
              )}
            </div>

            {invitesQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Carregando convites...
              </p>
            ) : !invitesQuery.data?.length ? (
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                {activeHousehold.sou_criador
                  ? "Nenhum convite ativo no momento. Gere um código para compartilhar no WhatsApp."
                  : "Peça ao criador da família para gerar um código de convite."}
              </p>
            ) : (
              <ul className="space-y-2">
                {invitesQuery.data.map((convite) => {
                  const shareUrl = `${origin}/convite/${convite.codigo}`;
                  const whatsappText = encodeURIComponent(
                    `Entre na família "${activeHousehold.nome}" no Markart usando o código ${convite.codigo} ou o link: ${shareUrl}`,
                  );
                  return (
                    <li
                      key={convite.id}
                      className="space-y-2 rounded-lg border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold tracking-widest">
                          {convite.codigo}
                        </span>
                        {activeHousehold.sou_criador && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Revogar convite"
                            className="h-10 w-10 text-destructive hover:text-destructive"
                            onClick={() =>
                              revokeInviteMutation.mutate(convite.id)
                            }
                            disabled={revokeInviteMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-10 flex-1 gap-1.5"
                          onClick={() =>
                            copyText(`code-${convite.id}`, convite.codigo)
                          }
                        >
                          {copiedId === `code-${convite.id}` ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          Copiar código
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-10 flex-1 gap-1.5"
                          onClick={() => copyText(`link-${convite.id}`, shareUrl)}
                        >
                          {copiedId === `link-${convite.id}` ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Link2 className="h-4 w-4" />
                          )}
                          Copiar link
                        </Button>

                        <a
                          href={`https://wa.me/?text=${whatsappText}`}
                          target="_blank"
                          rel="noreferrer"
                          className={buttonVariants({
                            size: "sm",
                            variant: "secondary",
                            className: "min-h-10 gap-1.5",
                          })}
                        >
                          <Share2 className="h-4 w-4" />
                          WhatsApp
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3 border-t pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Participar de outra família
            </h3>
            <form onSubmit={handleJoinFamily} className="flex gap-2">
              <Input
                placeholder="Código do convite"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="min-h-11 font-mono uppercase"
              />
              <Button
                type="submit"
                variant="outline"
                className="min-h-11"
                disabled={joinFamilyMutation.isPending}
              >
                Entrar
              </Button>
            </form>

            <form onSubmit={handleCreateFamily} className="flex gap-2">
              <Input
                placeholder="Nome de uma nova família"
                value={newFamilyName}
                onChange={(e) => setNewFamilyName(e.target.value)}
                className="min-h-11"
              />
              <Button
                type="submit"
                variant="outline"
                className="min-h-11"
                disabled={createFamilyMutation.isPending}
              >
                Criar
              </Button>
            </form>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
