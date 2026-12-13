"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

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
  createList,
  deleteList,
  duplicateList,
  updateList,
  type ListaCompras,
} from "@/lib/lists-api";

interface BaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  familiaId: string;
}

export function CreateListDialog({
  open,
  onOpenChange,
  token,
  familiaId,
}: BaseDialogProps) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState("");
  const [dataPrevista, setDataPrevista] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createList(token, familiaId, {
        titulo: titulo.trim(),
        data_prevista: dataPrevista ? dataPrevista : null,
      }),
    onSuccess: async () => {
      setTitulo("");
      setDataPrevista("");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["lists", familiaId] });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível criar o carrinho.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setErrorMessage("Informe um título para o carrinho.");
      return;
    }
    setErrorMessage(null);
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo carrinho</DialogTitle>
          <DialogDescription>
            Crie uma lista com data prevista ou deixe sem data para uso contínuo
            (ex.: &ldquo;Faltando em casa&rdquo;).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="create-list-title" className="text-sm font-medium">
              Título
            </label>
            <Input
              id="create-list-title"
              placeholder="Ex.: Mercado da Semana"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={120}
              className="min-h-12 text-base"
              autoFocus
              disabled={mutation.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="create-list-date"
                className="text-sm font-medium"
              >
                Data prevista (opcional)
              </label>
              {dataPrevista && (
                <button
                  type="button"
                  onClick={() => setDataPrevista("")}
                  className="text-xs text-muted-foreground underline"
                >
                  Limpar data
                </button>
              )}
            </div>
            <Input
              id="create-list-date"
              type="date"
              value={dataPrevista}
              onChange={(e) => setDataPrevista(e.target.value)}
              className="min-h-12 text-base"
              disabled={mutation.isPending}
            />
          </div>

          {errorMessage && (
            <p className="text-xs text-destructive">{errorMessage}</p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="min-h-11 gap-2"
              disabled={mutation.isPending}
            >
              {mutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Criar carrinho
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ListTargetDialogProps extends BaseDialogProps {
  lista: ListaCompras;
}

export function EditListDialog({
  open,
  onOpenChange,
  token,
  familiaId,
  lista,
}: ListTargetDialogProps) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState(lista.titulo);
  const [dataPrevista, setDataPrevista] = useState(lista.data_prevista ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      updateList(token, lista.id, {
        titulo: titulo.trim(),
        data_prevista: dataPrevista ? dataPrevista : null,
      }),
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["lists", familiaId] });
      await queryClient.invalidateQueries({ queryKey: ["list", lista.id] });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível atualizar o carrinho.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setErrorMessage("O título não pode ficar em branco.");
      return;
    }
    setErrorMessage(null);
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar carrinho</DialogTitle>
          <DialogDescription>
            Altere o título ou a data prevista da compra.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-list-title" className="text-sm font-medium">
              Título
            </label>
            <Input
              id="edit-list-title"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={120}
              className="min-h-12 text-base"
              disabled={mutation.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="edit-list-date" className="text-sm font-medium">
                Data prevista (opcional)
              </label>
              {dataPrevista && (
                <button
                  type="button"
                  onClick={() => setDataPrevista("")}
                  className="text-xs text-muted-foreground underline"
                >
                  Tornar contínua
                </button>
              )}
            </div>
            <Input
              id="edit-list-date"
              type="date"
              value={dataPrevista}
              onChange={(e) => setDataPrevista(e.target.value)}
              className="min-h-12 text-base"
              disabled={mutation.isPending}
            />
          </div>

          {errorMessage && (
            <p className="text-xs text-destructive">{errorMessage}</p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="min-h-11 gap-2"
              disabled={mutation.isPending}
            >
              {mutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Salvar alterações
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DuplicateListDialog({
  open,
  onOpenChange,
  token,
  familiaId,
  lista,
}: ListTargetDialogProps) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState(`Cópia de ${lista.titulo}`.slice(0, 120));
  const [dataPrevista, setDataPrevista] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      duplicateList(token, lista.id, {
        titulo: titulo.trim() || undefined,
        data_prevista: dataPrevista ? dataPrevista : null,
      }),
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["lists", familiaId] });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível duplicar o carrinho.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setErrorMessage("Informe um nome para a nova lista.");
      return;
    }
    setErrorMessage(null);
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Duplicar carrinho</DialogTitle>
          <DialogDescription>
            Todos os itens de &ldquo;{lista.titulo}&rdquo; serão copiados como
            não comprados para a nova lista.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dup-list-title" className="text-sm font-medium">
              Nome da nova lista
            </label>
            <Input
              id="dup-list-title"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={120}
              className="min-h-12 text-base"
              disabled={mutation.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="dup-list-date" className="text-sm font-medium">
                Data prevista (opcional)
              </label>
              {dataPrevista && (
                <button
                  type="button"
                  onClick={() => setDataPrevista("")}
                  className="text-xs text-muted-foreground underline"
                >
                  Limpar data
                </button>
              )}
            </div>
            <Input
              id="dup-list-date"
              type="date"
              value={dataPrevista}
              onChange={(e) => setDataPrevista(e.target.value)}
              className="min-h-12 text-base"
              disabled={mutation.isPending}
            />
          </div>

          {errorMessage && (
            <p className="text-xs text-destructive">{errorMessage}</p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="min-h-11 gap-2"
              disabled={mutation.isPending}
            >
              {mutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Duplicar lista
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteListDialog({
  open,
  onOpenChange,
  token,
  familiaId,
  lista,
}: ListTargetDialogProps) {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => deleteList(token, lista.id),
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["lists", familiaId] });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Não foi possível excluir o carrinho.",
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir carrinho?</DialogTitle>
          <DialogDescription>
            Tem certeza que deseja excluir{" "}
            <strong>&ldquo;{lista.titulo}&rdquo;</strong>? Esta ação remove
            todos os itens da lista e não pode ser desfeita.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <p className="text-xs text-destructive">{errorMessage}</p>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 gap-2"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            Excluir carrinho
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
