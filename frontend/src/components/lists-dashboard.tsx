"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  Copy,
  Infinity as InfinityIcon,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  CreateListDialog,
  DuplicateListDialog,
  EditListDialog,
} from "@/components/list-dialogs";
import {
  HoldToConfirmButton,
  SegmentedPillTabs,
  SkeletonHandoff,
  ToggleSquashButton,
} from "@/components/motion";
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
  deleteList,
  fetchHouseholdLists,
  formatPlannedDate,
  type ListaCompras,
  type StatusLista,
} from "@/lib/lists-api";

interface ListsDashboardProps {
  token: string;
  familia: Familia;
}

export function ListsDashboard({ token, familia }: ListsDashboardProps) {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingList, setEditingList] = useState<ListaCompras | null>(null);
  const [duplicatingList, setDuplicatingList] = useState<ListaCompras | null>(
    null,
  );
  const [selectedTab, setSelectedTab] = useState<StatusLista | null>(null);

  const listsQuery = useQuery({
    queryKey: ["lists", familia.id],
    queryFn: () => fetchHouseholdLists(token, familia.id),
  });

  const deleteListMutation = useMutation({
    mutationFn: (listaId: string) => deleteList(token, listaId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["lists", familia.id] });
    },
  });

  const { inProgress, active, completed } = useMemo(() => {
    const all = listsQuery.data ?? [];
    return {
      inProgress: all.filter((l) => l.status === "em_andamento"),
      active: all.filter((l) => l.status === "ativa"),
      completed: all.filter((l) => l.status === "concluida"),
    };
  }, [listsQuery.data]);

  const effectiveTab: StatusLista = useMemo(() => {
    if (selectedTab !== null) return selectedTab;
    if (inProgress.length > 0) return "em_andamento";
    return "ativa";
  }, [selectedTab, inProgress.length]);

  const visibleLists = useMemo(() => {
    if (effectiveTab === "em_andamento") return inProgress;
    if (effectiveTab === "concluida") return completed;
    return active;
  }, [effectiveTab, inProgress, active, completed]);

  function renderListCard(lista: ListaCompras) {
    const formattedDate = formatPlannedDate(lista.data_prevista);
    const isCompleted = lista.status === "concluida";
    const isInProgress = lista.status === "em_andamento";

    return (
      <Card
        key={lista.id}
        className={
          isInProgress
            ? "ring-2 ring-primary/55"
            : isCompleted
              ? "bg-card/75"
              : undefined
        }
      >
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href={`/listas/${lista.id}`}
            className="min-w-0 flex-1 space-y-1.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-heading text-lg font-bold tracking-tight text-foreground">
                {lista.titulo}
              </h3>

              {isInProgress && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
                  <ShoppingBag className="h-3 w-3" />
                  Em Andamento
                </span>
              )}

              {isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                  <CheckCircle2 className="h-3 w-3" />
                  Concluída
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {formattedDate ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {formattedDate}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <InfinityIcon className="h-3.5 w-3.5 text-primary" />
                  Lista contínua
                </span>
              )}

              <span className="font-bold text-primary tabular-nums">
                {lista.total_itens === 0
                  ? "0 itens"
                  : `${lista.itens_comprados}/${lista.total_itens} comprados`}
              </span>

              <span>por {lista.criado_por_nome}</span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:pt-0">
            <Link
              href={`/listas/${lista.id}`}
              className={buttonVariants({
                variant: isInProgress ? "cta" : "default",
                size: "default",
                className: "min-h-12 px-4",
              })}
            >
              {isInProgress ? "Continuar compra" : "Abrir"}
            </Link>

            {!isCompleted && (
              <ToggleSquashButton
                aria-label="Editar carrinho"
                onClick={() => setEditingList(lista)}
                className="h-12 w-12 px-0"
              >
                <Pencil className="h-4 w-4" />
              </ToggleSquashButton>
            )}

            <ToggleSquashButton
              aria-label="Duplicar carrinho"
              onClick={() => setDuplicatingList(lista)}
              className="h-12 w-12 px-0"
            >
              <Copy className="h-4 w-4" />
            </ToggleSquashButton>

            {lista.sou_criador && (
              <HoldToConfirmButton
                ariaLabel={`Segure para excluir ${lista.titulo}`}
                disabled={deleteListMutation.isPending}
                onConfirm={() => deleteListMutation.mutate(lista.id)}
              />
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
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Carrinhos de {familia.nome}
          </h2>
          <p className="text-sm text-muted-foreground">
            Crie listas com data prevista ou listas contínuas para a família.
          </p>
        </div>

        <Button
          type="button"
          variant="cta"
          className="min-h-12 w-full gap-2 text-base sm:w-auto"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
          Novo carrinho
        </Button>
      </div>

      <SegmentedPillTabs<StatusLista>
        layoutId={`dashboard-status-${familia.id}`}
        value={effectiveTab}
        onChange={setSelectedTab}
        options={[
          {
            value: "em_andamento",
            label: "Em Andamento",
            count: inProgress.length,
          },
          {
            value: "ativa",
            label: "Ativas",
            count: active.length,
          },
          {
            value: "concluida",
            label: "Concluídas",
            count: completed.length,
          },
        ]}
        className="w-full"
      />

      <SkeletonHandoff isLoading={listsQuery.isLoading} rows={3}>
        {listsQuery.error ? (
          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="text-destructive">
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
                className="min-h-12"
                onClick={() => listsQuery.refetch()}
              >
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        ) : (listsQuery.data?.length ?? 0) === 0 ? (
          <Card className="border-dashed">
            <CardHeader className="items-center text-center">
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-elevated text-primary">
                <ShoppingCart className="h-6 w-6" />
              </div>
              <CardTitle>Nenhum carrinho ainda</CardTitle>
              <CardDescription>
                Crie o primeiro carrinho da família para começar a adicionar
                itens.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : visibleLists.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              {effectiveTab === "em_andamento"
                ? "Nenhuma compra em andamento no momento."
                : effectiveTab === "ativa"
                  ? "Nenhuma lista ativa no momento."
                  : "Nenhuma lista concluída ainda."}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">{visibleLists.map(renderListCard)}</div>
        )}
      </SkeletonHandoff>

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
    </div>
  );
}
