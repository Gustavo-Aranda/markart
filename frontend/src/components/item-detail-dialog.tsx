"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { HoldToConfirmButton } from "@/components/motion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import {
  deleteListItem,
  updateListItem,
  type ItemLista,
} from "@/lib/items-api";
import type { Categoria, UnidadeMedida } from "@/lib/lists-api";

interface ItemDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  familiaId: string;
  listaId: string;
  item: ItemLista;
  categories: Categoria[];
  units: UnidadeMedida[];
}

export function ItemDetailDialog({
  open,
  onOpenChange,
  token,
  familiaId,
  listaId,
  item,
  categories,
  units,
}: ItemDetailDialogProps) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(item.produto_nome);
  const [quantidade, setQuantidade] = useState(String(item.quantidade));
  const [unidadeCodigo, setUnidadeCodigo] = useState(item.unidade_codigo);
  const [categoriaId, setCategoriaId] = useState(String(item.categoria_id));
  const [observacao, setObservacao] = useState(item.observacao ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedUnit = units.find((u) => u.codigo === unidadeCodigo);

  const updateMutation = useMutation({
    mutationFn: () => {
      const parsedQty = Number(quantidade.replace(",", "."));
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        throw new Error("Informe uma quantidade maior que zero.");
      }
      if (
        selectedUnit &&
        !selectedUnit.permite_decimal &&
        !Number.isInteger(parsedQty)
      ) {
        throw new Error(
          `A unidade "${selectedUnit.codigo}" aceita apenas números inteiros.`,
        );
      }
      return updateListItem(token, item.id, {
        nome: nome.trim(),
        quantidade: parsedQty,
        unidade_codigo: unidadeCodigo,
        categoria_id: Number(categoriaId),
        observacao: observacao.trim() ? observacao.trim() : null,
      });
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["items", listaId] }),
        queryClient.invalidateQueries({ queryKey: ["lists", familiaId] }),
        queryClient.invalidateQueries({
          queryKey: ["autocomplete", familiaId],
        }),
      ]);
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Não foi possível salvar o item.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListItem(token, item.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["items", listaId] }),
        queryClient.invalidateQueries({ queryKey: ["list", listaId] }),
        queryClient.invalidateQueries({ queryKey: ["lists", familiaId] }),
      ]);
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível excluir o item.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) {
      setErrorMessage("O nome do produto não pode ficar em branco.");
      return;
    }
    setErrorMessage(null);
    updateMutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Detalhar item</DialogTitle>
          <DialogDescription>
            Ajuste quantidade, unidade, corredor ou observação breve.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="item-name" className="text-sm font-semibold">
              Produto
            </label>
            <Input
              id="item-name"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
              className="min-h-12 text-base"
              disabled={updateMutation.isPending}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="item-qty" className="text-sm font-semibold">
                Quantidade
              </label>
              <Input
                id="item-qty"
                type="number"
                inputMode={
                  selectedUnit?.permite_decimal ? "decimal" : "numeric"
                }
                min={selectedUnit?.permite_decimal ? "0.001" : "1"}
                step={selectedUnit?.permite_decimal ? "any" : "1"}
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className="min-h-12 text-base font-bold text-primary tabular-nums"
                disabled={updateMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="item-unit" className="text-sm font-semibold">
                Unidade
              </label>
              <select
                id="item-unit"
                value={unidadeCodigo}
                onChange={(e) => setUnidadeCodigo(e.target.value)}
                className="flex min-h-12 w-full rounded-xl border border-input bg-surface-elevated px-3.5 py-2 font-sans text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/25"
                disabled={updateMutation.isPending}
              >
                {units.map((u) => (
                  <option key={u.codigo} value={u.codigo}>
                    {u.codigo} — {u.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-category" className="text-sm font-semibold">
              Corredor / Categoria
            </label>
            <select
              id="item-category"
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              className="flex min-h-12 w-full rounded-xl border border-input bg-surface-elevated px-3.5 py-2 font-sans text-base text-foreground outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/25"
              disabled={updateMutation.isPending}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-notes" className="text-sm font-semibold">
              Observação breve (opcional)
            </label>
            <Input
              id="item-notes"
              placeholder="Ex.: marca X, sem lactose..."
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              maxLength={200}
              className="min-h-12 text-base"
              disabled={updateMutation.isPending}
            />
          </div>

          {errorMessage && (
            <p className="text-xs font-semibold text-destructive">
              {errorMessage}
            </p>
          )}

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <HoldToConfirmButton
              label="Segure p/ remover"
              holdingLabel="Removendo..."
              ariaLabel={`Segure para remover ${item.produto_nome}`}
              disabled={deleteMutation.isPending || updateMutation.isPending}
              onConfirm={() => deleteMutation.mutate()}
              className="w-full sm:w-auto"
            />

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-12 flex-1 sm:flex-initial"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="min-h-12 flex-1 gap-2 sm:flex-initial"
                disabled={updateMutation.isPending || deleteMutation.isPending}
              >
                {updateMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Salvar
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
