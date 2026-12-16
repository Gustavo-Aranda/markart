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
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import {
  AnimatedIconSwap,
  HoldToConfirmButton,
  SkeletonHandoff,
} from "@/components/motion";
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
            <Users className="h-5 w-5 text-primary" />
            {activeHousehold.nome}
          </DialogTitle>
          <DialogDescription>
            Gerencie membros, convites compartilháveis ou alterne entre suas
            famílias.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {actionError && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-semibold text-destructive">
              {actionError}
            </div>
          )}

          {households.length > 1 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                Alternar família ativa
              </h3>
              <div className="flex flex-wrap gap-2">
                {households.map((fam) => {
                  const isActive = fam.id === activeHousehold.id;
                  return (
                    <Button
                      key={fam.id}
                      type="button"
                      variant={isActive ? "default" : "outline"}
                      className="min-h-12"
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
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary tabular-nums">
              Membros ({membersQuery.data?.length ?? "..."})
            </h3>
            <SkeletonHandoff
              isLoading={membersQuery.isLoading}
              skeletonRows={2}
              skeletonRowClassName="min-h-12"
            >
              <ul className="divide-y divide-border/70 rounded-xl border border-border/80 bg-background/65">
                {membersQuery.data?.map((membro) => (
                  <li
                    key={membro.usuario_id}
                    className="flex min-h-12 items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-semibold text-foreground">
                      {membro.nome_exibicao}
                    </span>
                    {membro.eh_criador && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 text-xs font-bold text-primary">
                        <Crown className="h-3.5 w-3.5" />
                        Criador
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </SkeletonHandoff>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                Convites ativos
              </h3>
              {activeHousehold.sou_criador && (
                <Button
                  type="button"
                  variant="cta"
                  className="min-h-12 gap-1.5"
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
              <p className="rounded-xl border border-dashed border-border bg-background/60 p-3.5 text-xs text-muted-foreground">
                {activeHousehold.sou_criador
                  ? "Nenhum convite ativo no momento. Gere um código para compartilhar no WhatsApp."
                  : "Peça ao criador da família para gerar um código de convite."}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {invitesQuery.data.map((convite) => {
                  const shareUrl = `${origin}/convite/${convite.codigo}`;
                  const whatsappText = encodeURIComponent(
                    `Entre na família "${activeHousehold.nome}" no Markart usando o código ${convite.codigo} ou o link: ${shareUrl}`,
                  );
                  const isCodeCopied = copiedId === `code-${convite.id}`;
                  const isLinkCopied = copiedId === `link-${convite.id}`;

                  return (
                    <li
                      key={convite.id}
                      className="space-y-2.5 rounded-xl border border-border/80 bg-background/70 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-base font-bold tracking-widest text-primary tabular-nums">
                          {convite.codigo}
                        </span>
                        {activeHousehold.sou_criador && (
                          <HoldToConfirmButton
                            ariaLabel={`Segure para revogar o convite ${convite.codigo}`}
                            onConfirm={() =>
                              revokeInviteMutation.mutate(convite.id)
                            }
                            disabled={revokeInviteMutation.isPending}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-12 flex-1 gap-2"
                          onClick={() =>
                            copyText(`code-${convite.id}`, convite.codigo)
                          }
                        >
                          <AnimatedIconSwap
                            stateKey={isCodeCopied ? "copied" : "copy"}
                          >
                            {isCodeCopied ? (
                              <Check className="h-4 w-4 text-primary" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </AnimatedIconSwap>
                          {isCodeCopied ? "Copiado!" : "Copiar código"}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-12 flex-1 gap-2"
                          onClick={() => copyText(`link-${convite.id}`, shareUrl)}
                        >
                          <AnimatedIconSwap
                            stateKey={isLinkCopied ? "copied" : "link"}
                          >
                            {isLinkCopied ? (
                              <Check className="h-4 w-4 text-primary" />
                            ) : (
                              <Link2 className="h-4 w-4" />
                            )}
                          </AnimatedIconSwap>
                          {isLinkCopied ? "Link copiado!" : "Copiar link"}
                        </Button>

                        <a
                          href={`https://wa.me/?text=${whatsappText}`}
                          target="_blank"
                          rel="noreferrer"
                          className={buttonVariants({
                            variant: "secondary",
                            className: "min-h-12 gap-1.5",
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

          <section className="space-y-3 border-t border-border/70 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
              Participar de outra família
            </h3>
            <form onSubmit={handleJoinFamily} className="flex gap-2">
              <Input
                placeholder="Código do convite"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="min-h-12 text-base font-bold uppercase tracking-wider tabular-nums"
              />
              <Button
                type="submit"
                variant="outline"
                className="min-h-12"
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
                className="min-h-12 text-base"
              />
              <Button
                type="submit"
                variant="outline"
                className="min-h-12"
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
