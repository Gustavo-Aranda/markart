"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Play, Users } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { fetchHouseholdMembers } from "@/lib/households-api";
import { startListShopping, type ListaCompras } from "@/lib/lists-api";

interface StartShoppingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  currentUserId: string;
  lista: ListaCompras;
}

export function StartShoppingDialog({
  open,
  onOpenChange,
  token,
  currentUserId,
  lista,
}: StartShoppingDialogProps) {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ["household-members", lista.familia_id],
    queryFn: () => fetchHouseholdMembers(token, lista.familia_id),
    enabled: open,
  });

  const otherMembers = (membersQuery.data ?? []).filter(
    (m) => m.usuario_id !== currentUserId,
  );

  function toggleCompanion(userId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  const startMutation = useMutation({
    mutationFn: () =>
      startListShopping(token, lista.id, Array.from(selectedIds)),
    onSuccess: async (updated) => {
      setErrorMessage(null);
      setSelectedIds(new Set());
      queryClient.setQueryData(["list", lista.id], updated);
      await queryClient.invalidateQueries({
        queryKey: ["lists", lista.familia_id],
      });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível iniciar a Ida ao Mercado.",
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Alguém mais vai com você?
          </DialogTitle>
          <DialogDescription>
            Selecione quem da família vai às compras junto com você. Apenas você
            e as pessoas selecionadas poderão marcar o checklist e finalizar a
            compra.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {errorMessage && (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs font-semibold text-destructive">
              {errorMessage}
            </p>
          )}

          {membersQuery.isLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Carregando membros da família...</span>
            </div>
          ) : otherMembers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-background/60 p-3.5 text-xs text-muted-foreground">
              Não há outros membros na família ainda. Você iniciará a compra
              sozinho.
            </p>
          ) : (
            <ul className="space-y-2">
              {otherMembers.map((membro) => {
                const selected = selectedIds.has(membro.usuario_id);
                return (
                  <li key={membro.usuario_id}>
                    <button
                      type="button"
                      onClick={() => toggleCompanion(membro.usuario_id)}
                      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                        selected
                          ? "border-primary bg-primary/10"
                          : "border-border/80 bg-surface-elevated hover:bg-card/55"
                      }`}
                    >
                      <span className="truncate font-semibold text-foreground">
                        {membro.nome_exibicao}
                      </span>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/45 bg-surface-elevated"
                        }`}
                      >
                        {selected && <Check className="h-4 w-4 stroke-[3]" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-12"
            onClick={() => onOpenChange(false)}
            disabled={startMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="cta"
            className="min-h-12 gap-2 tabular-nums"
            disabled={startMutation.isPending || membersQuery.isLoading}
            onClick={() => startMutation.mutate()}
          >
            {startMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {selectedIds.size === 0
              ? "Ir sozinho"
              : `Iniciar com +${selectedIds.size}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
