"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2, Plus, ShoppingCart } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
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
  completeListShopping,
  fetchHouseholdLists,
  type ListaCompletePayload,
  type ListaCompras,
} from "@/lib/lists-api";

interface CompleteListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  lista: ListaCompras;
  missingCount: number;
  onCompleted: () => void;
}

export function CompleteListDialog({
  open,
  onOpenChange,
  token,
  lista,
  missingCount,
  onCompleted,
}: CompleteListDialogProps) {
  const queryClient = useQueryClient();
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitle, setNewTitle] = useState(
    `Faltantes de ${lista.titulo}`.slice(0, 120),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const listsQuery = useQuery({
    queryKey: ["lists", lista.familia_id],
    queryFn: () => fetchHouseholdLists(token, lista.familia_id),
    enabled: open,
  });

  const openFamilyLists = (listsQuery.data ?? []).filter(
    (item) => item.status !== "concluida" && item.id !== lista.id,
  );

  const completeMutation = useMutation({
    mutationFn: (payload: ListaCompletePayload) =>
      completeListShopping(token, lista.id, payload),
    onSuccess: async (res) => {
      setErrorMessage(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["list", lista.id] }),
        queryClient.invalidateQueries({ queryKey: ["items", lista.id] }),
        queryClient.invalidateQueries({ queryKey: ["lists", lista.familia_id] }),
        queryClient.invalidateQueries({
          queryKey: ["last-completed-missing", lista.familia_id],
        }),
        ...(res.lista_destino_id
          ? [
              queryClient.invalidateQueries({
                queryKey: ["items", res.lista_destino_id],
              }),
              queryClient.invalidateQueries({
                queryKey: ["list", res.lista_destino_id],
              }),
            ]
          : []),
      ]);
      onOpenChange(false);
      onCompleted();
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível finalizar a compra.",
      );
    },
  });

  function handleCreateAndTransfer(e: FormEvent) {
    e.preventDefault();
    const cleaned = newTitle.trim();
    if (!cleaned) {
      setErrorMessage("Informe o título da nova lista.");
      return;
    }
    completeMutation.mutate({
      acao_faltantes: "transferir",
      criar_nova_lista: true,
      novo_titulo: cleaned,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Transferir os itens faltantes para uma das listas?
          </DialogTitle>
          <DialogDescription>
            Restaram{" "}
            <strong className="font-bold text-primary tabular-nums">
              {missingCount} {missingCount === 1 ? "item" : "itens"}
            </strong>{" "}
            sem marcar em &ldquo;{lista.titulo}&rdquo;. Escolha uma lista aberta
            da família, crie uma nova ou descarte a transferência.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {errorMessage && (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs font-semibold text-destructive">
              {errorMessage}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Listas abertas da família
            </p>

            {listsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Buscando listas abertas...</span>
              </div>
            ) : openFamilyLists.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-background/60 p-3 text-xs text-muted-foreground">
                Não há outras listas abertas na família no momento.
              </p>
            ) : (
              <div className="space-y-2">
                {openFamilyLists.map((target) => (
                  <Button
                    key={target.id}
                    type="button"
                    variant="outline"
                    className="min-h-12 w-full justify-between px-3.5 text-left"
                    disabled={completeMutation.isPending}
                    onClick={() =>
                      completeMutation.mutate({
                        acao_faltantes: "transferir",
                        lista_destino_id: target.id,
                      })
                    }
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <ShoppingCart className="h-4 w-4 shrink-0 text-primary" />
                      <span className="truncate font-semibold">
                        {target.titulo}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
                  </Button>
                ))}
              </div>
            )}
          </div>

          {!creatingNew ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-12 w-full gap-2"
              disabled={completeMutation.isPending}
              onClick={() => setCreatingNew(true)}
            >
              <Plus className="h-4 w-4" />
              Criar nova lista com os faltantes
            </Button>
          ) : (
            <form
              onSubmit={handleCreateAndTransfer}
              className="space-y-2.5 rounded-xl border border-border/80 bg-card/45 p-3.5"
            >
              <label
                htmlFor="new-missing-list-title"
                className="text-xs font-bold uppercase tracking-wider text-primary"
              >
                Nome da nova lista
              </label>
              <Input
                id="new-missing-list-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={120}
                className="min-h-12 text-base"
                autoFocus
                disabled={completeMutation.isPending}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-12 flex-1"
                  onClick={() => setCreatingNew(false)}
                >
                  Voltar
                </Button>
                <Button
                  type="submit"
                  variant="cta"
                  className="min-h-12 flex-1 gap-1.5"
                  disabled={completeMutation.isPending}
                >
                  {completeMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Criar e transferir
                </Button>
              </div>
            </form>
          )}

          <div className="border-t border-border/70 pt-3">
            <Button
              type="button"
              variant="ghost"
              className="min-h-12 w-full text-muted-foreground hover:text-foreground"
              disabled={completeMutation.isPending}
              onClick={() =>
                completeMutation.mutate({ acao_faltantes: "descartar" })
              }
            >
              {completeMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Descartar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
