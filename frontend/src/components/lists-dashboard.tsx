"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Infinity as InfinityIcon,
  Loader2,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  CreateListDialog,
  DeleteListDialog,
  DuplicateListDialog,
  EditListDialog,
} from "@/components/list-dialogs";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Familia } from "@/lib/households-api";
import {
  fetchHouseholdLists,
  formatPlannedDate,
  type ListaCompras,
} from "@/lib/lists-api";

interface ListsDashboardProps {
  token: string;
  familia: Familia;
}

export function ListsDashboard({ token, familia }: ListsDashboardProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingList, setEditingList] = useState<ListaCompras | null>(null);
  const [duplicatingList, setDuplicatingList] = useState<ListaCompras | null>(
    null,
  );
  const [deletingList, setDeletingList] = useState<ListaCompras | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  const listsQuery = useQuery({
    queryKey: ["lists", familia.id],
    queryFn: () => fetchHouseholdLists(token, familia.id),
  });

  const { inProgress, active, completed } = useMemo(() => {
    const all = listsQuery.data ?? [];
    return {
      inProgress: all.filter((l) => l.status === "em_andamento"),
      active: all.filter((l) => l.status === "ativa"),
      completed: all.filter((l) => l.status === "concluida"),
    };
  }, [listsQuery.data]);

  function renderListCard(lista: ListaCompras) {
    const formattedDate = formatPlannedDate(lista.data_prevista);
    const isCompleted = lista.status === "concluida";
    const isInProgress = lista.status === "em_andamento";

    return (
      <Card
        key={lista.id}
        className={
          isInProgress
            ? "border-primary/60 bg-primary/[0.03]"
            : isCompleted
              ? "opacity-90"
              : undefined
        }
      >
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href={`/listas/${lista.id}`}
            className="min-w-0 flex-1 space-y-1.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-semibold tracking-tight">
                {lista.titulo}
              </h3>

              {isInProgress && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                  <ShoppingBag className="h-3 w-3" />
                  Em Andamento
                </span>
              )}

              {isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Concluída
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {formattedDate ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {formattedDate}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <InfinityIcon className="h-3.5 w-3.5" />
                  Lista contínua
                </span>
              )}

              <span>
                {lista.total_itens === 0
                  ? "Nenhum item"
                  : `${lista.itens_comprados}/${lista.total_itens} comprados`}
              </span>

              <span>Criada por {lista.criado_por_nome}</span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:pt-0">
            <Link
              href={`/listas/${lista.id}`}
              className={buttonVariants({
                variant: isInProgress ? "default" : "outline",
                size: "sm",
                className: "min-h-10 px-3",
              })}
            >
              {isInProgress ? "Continuar compra" : "Abrir"}
            </Link>

            {!isCompleted && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10"
                aria-label="Editar carrinho"
                onClick={() => setEditingList(lista)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10"
              aria-label="Duplicar carrinho"
              onClick={() => setDuplicatingList(lista)}
            >
              <Copy className="h-4 w-4" />
            </Button>

            {lista.sou_criador && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-destructive hover:text-destructive"
                aria-label="Excluir carrinho"
                onClick={() => setDeletingList(lista)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Carrinhos de {familia.nome}
          </h2>
          <p className="text-sm text-muted-foreground">
            Crie listas com data prevista ou listas contínuas para a família.
          </p>
        </div>

        <Button
          type="button"
          className="min-h-12 w-full gap-2 text-base sm:w-auto"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-5 w-5" />
          Novo carrinho
        </Button>
      </div>

      {listsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Carregando carrinhos...</span>
        </div>
      ) : listsQuery.error ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Erro ao carregar carrinhos
            </CardTitle>
            <CardDescription>
              {listsQuery.error instanceof Error
                ? listsQuery.error.message
                : "Tente novamente."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => listsQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : (listsQuery.data?.length ?? 0) === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <ShoppingCart className="h-6 w-6" />
            </div>
            <CardTitle className="text-base">Nenhum carrinho ainda</CardTitle>
            <CardDescription>
              Crie o primeiro carrinho da família para começar a adicionar itens.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-6">
          {inProgress.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
                Em Andamento ({inProgress.length})
              </h3>
              <div className="space-y-2.5">{inProgress.map(renderListCard)}</div>
            </section>
          )}

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Ativas ({active.length})
            </h3>
            {active.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                Nenhuma lista ativa no momento.
              </p>
            ) : (
              <div className="space-y-2.5">{active.map(renderListCard)}</div>
            )}
          </section>

          {completed.length > 0 && (
            <section className="space-y-2.5">
              <button
                type="button"
                className="flex min-h-10 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
                onClick={() => setShowCompleted((prev) => !prev)}
              >
                {showCompleted ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                Concluídas ({completed.length})
              </button>

              {showCompleted && (
                <div className="space-y-2.5">
                  {completed.map(renderListCard)}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <CreateListDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        token={token}
        familiaId={familia.id}
      />

      {editingList && (
        <EditListDialog
          key={`edit-${editingList.id}-${editingList.atualizado_em}`}
          open
          onOpenChange={(open) => {
            if (!open) setEditingList(null);
          }}
          token={token}
          familiaId={familia.id}
          lista={editingList}
        />
      )}

      {duplicatingList && (
        <DuplicateListDialog
          key={`dup-${duplicatingList.id}`}
          open
          onOpenChange={(open) => {
            if (!open) setDuplicatingList(null);
          }}
          token={token}
          familiaId={familia.id}
          lista={duplicatingList}
        />
      )}

      {deletingList && (
        <DeleteListDialog
          key={`del-${deletingList.id}`}
          open
          onOpenChange={(open) => {
            if (!open) setDeletingList(null);
          }}
          token={token}
          familiaId={familia.id}
          lista={deletingList}
        />
      )}
    </div>
  );
}
