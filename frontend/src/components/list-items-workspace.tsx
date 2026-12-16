"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  ListOrdered,
  Loader2,
  Pencil,
  Plus,
  ShoppingBasket,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { CompleteListDialog } from "@/components/complete-list-dialog";
import { ItemDetailDialog } from "@/components/item-detail-dialog";
import {
  AnimatedIconSwap,
  RubberBandRail,
  SegmentedPillTabs,
  SkeletonHandoff,
  ToggleSquashButton,
} from "@/components/motion";
import { ShoppingItemRow } from "@/components/shopping-item-row";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { ApiError } from "@/lib/api-client";
import {
  addItemToList,
  autocompleteProducts,
  checkListItem,
  deleteListItem,
  fetchListItems,
  formatQuantity,
  updateListItem,
  type AddItemResult,
  type ItemLista,
  type ProdutoSugestao,
} from "@/lib/items-api";
import {
  completeListShopping,
  type Categoria,
  type ListaCompras,
  type UnidadeMedida,
} from "@/lib/lists-api";

type SortMode = "aisle" | "insertion";

interface MergeToastState {
  item: ItemLista;
  quantidadeAnterior: number;
  quantidadeAdicionada: number;
}

interface ListItemsWorkspaceProps {
  token: string;
  lista: ListaCompras;
  categories: Categoria[];
  units: UnidadeMedida[];
}

export function ListItemsWorkspace({
  token,
  lista,
  categories,
  units,
}: ListItemsWorkspaceProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [itemName, setItemName] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("aisle");
  const [selectedAisleId, setSelectedAisleId] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<ItemLista | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mergeToast, setMergeToast] = useState<MergeToastState | null>(null);
  const [cartExpanded, setCartExpanded] = useState(true);
  const [editInMarket, setEditInMarket] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);

  const isShopping = lista.status === "em_andamento";
  const isReadOnly = lista.status === "concluida";
  const canCheckInMarket = isShopping && lista.sou_participante_compra;

  const wakeLock = useWakeLock(canCheckInMarket);

  useEffect(() => {
    const cleaned = itemName.trim();
    const timer = setTimeout(() => {
      setDebouncedQuery(cleaned);
    }, 180);
    return () => clearTimeout(timer);
  }, [itemName]);

  useEffect(() => {
    if (!mergeToast) return;
    const timer = setTimeout(() => setMergeToast(null), 7000);
    return () => clearTimeout(timer);
  }, [mergeToast]);

  const itemsQuery = useQuery({
    queryKey: ["items", lista.id],
    queryFn: () => fetchListItems(token, lista.id),
  });

  const autocompleteQuery = useQuery({
    queryKey: ["autocomplete", lista.familia_id, debouncedQuery],
    queryFn: () =>
      autocompleteProducts(token, lista.familia_id, debouncedQuery),
    enabled: !isReadOnly && debouncedQuery.length >= 1,
  });

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["items", lista.id] }),
      queryClient.invalidateQueries({ queryKey: ["list", lista.id] }),
      queryClient.invalidateQueries({ queryKey: ["lists", lista.familia_id] }),
      queryClient.invalidateQueries({
        queryKey: ["autocomplete", lista.familia_id],
      }),
    ]);
  }

  const addMutation = useMutation({
    mutationFn: (payload: {
      nome: string;
      categoria_id?: number;
      unidade_codigo?: string;
      forcar_novo?: boolean;
    }) => addItemToList(token, lista.id, payload),
    onMutate: async (payload) => {
      setItemName("");
      setDebouncedQuery("");
      setDropdownOpen(false);
      setActionError(null);
      inputRef.current?.focus();

      await queryClient.cancelQueries({ queryKey: ["items", lista.id] });
      const previousItems = queryClient.getQueryData<ItemLista[]>([
        "items",
        lista.id,
      ]);

      const normalizedName = payload.nome
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
      const existingUnpurchased = !payload.forcar_novo
        ? previousItems?.find(
            (i) =>
              !i.comprado &&
              i.produto_nome.trim().replace(/\s+/g, " ").toLowerCase() ===
                normalizedName,
          )
        : undefined;

      if (previousItems) {
        if (existingUnpurchased) {
          queryClient.setQueryData<ItemLista[]>(
            ["items", lista.id],
            previousItems.map((i) =>
              i.id === existingUnpurchased.id
                ? { ...i, quantidade: i.quantidade + 1 }
                : i,
            ),
          );
        } else {
          const defaultCat =
            categories.find((c) => c.id === payload.categoria_id) ??
            categories.find((c) => c.slug === "outros") ??
            categories[0];
          const maxOrder = previousItems.reduce(
            (acc, i) => Math.max(acc, i.ordem_insercao),
            -1,
          );
          const nowIso = new Date().toISOString();
          const optimisticItem: ItemLista = {
            id: `temp-${Date.now()}`,
            lista_id: lista.id,
            produto_id: `temp-prod-${Date.now()}`,
            produto_nome: payload.nome.trim().replace(/\s+/g, " "),
            categoria_id: defaultCat?.id ?? 7,
            categoria_nome: defaultCat?.nome ?? "Outros",
            categoria_ordem: defaultCat?.ordem_corredor ?? 7,
            unidade_codigo: payload.unidade_codigo ?? "un",
            quantidade: 1,
            observacao: null,
            comprado: false,
            ordem_insercao: maxOrder + 1,
            adicionado_por: null,
            pode_editar: true,
            comprado_por: null,
            comprado_em: null,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };
          queryClient.setQueryData<ItemLista[]>(
            ["items", lista.id],
            [...previousItems, optimisticItem],
          );
        }
      }

      return { previousItems };
    },
    onSuccess: async (result: AddItemResult) => {
      if (
        result.acao_aplicada === "somado" &&
        result.quantidade_anterior !== null
      ) {
        setMergeToast({
          item: result.item,
          quantidadeAnterior: result.quantidade_anterior,
          quantidadeAdicionada: result.quantidade_adicionada,
        });
      }

      await invalidateAll();
      inputRef.current?.focus();
    },
    onError: (err, _payload, context) => {
      if (context?.previousItems) {
        queryClient.setQueryData(["items", lista.id], context.previousItems);
      }
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível adicionar o item.",
      );
    },
  });

  const checkMutation = useMutation({
    mutationFn: ({ itemId, comprado }: { itemId: string; comprado: boolean }) =>
      checkListItem(token, itemId, comprado),
    onMutate: async ({ itemId, comprado }) => {
      setActionError(null);
      await queryClient.cancelQueries({ queryKey: ["items", lista.id] });
      const previousItems = queryClient.getQueryData<ItemLista[]>([
        "items",
        lista.id,
      ]);

      if (previousItems) {
        const updated = previousItems.map((i) =>
          i.id === itemId
            ? {
                ...i,
                comprado,
                comprado_em: comprado ? new Date().toISOString() : null,
              }
            : i,
        );
        queryClient.setQueryData(["items", lista.id], updated);

        const compradosCount = updated.filter((i) => i.comprado).length;
        queryClient.setQueryData<ListaCompras>(["list", lista.id], (old) =>
          old ? { ...old, itens_comprados: compradosCount } : old,
        );
      }

      return { previousItems };
    },
    onError: (err, _vars, context) => {
      if (context?.previousItems) {
        queryClient.setQueryData(["items", lista.id], context.previousItems);
      }
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível atualizar o item.",
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["items", lista.id] });
      void queryClient.invalidateQueries({ queryKey: ["list", lista.id] });
      void queryClient.invalidateQueries({
        queryKey: ["lists", lista.familia_id],
      });
    },
  });

  const directCompleteMutation = useMutation({
    mutationFn: () =>
      completeListShopping(token, lista.id, { acao_faltantes: "descartar" }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["list", lista.id] }),
        queryClient.invalidateQueries({ queryKey: ["items", lista.id] }),
        queryClient.invalidateQueries({ queryKey: ["lists", lista.familia_id] }),
        queryClient.invalidateQueries({
          queryKey: ["last-completed-missing", lista.familia_id],
        }),
      ]);
      router.push("/");
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível finalizar a compra.",
      );
    },
  });

  const undoMergeMutation = useMutation({
    mutationFn: async (toast: MergeToastState) => {
      await updateListItem(token, toast.item.id, {
        quantidade: toast.quantidadeAnterior,
      });
    },
    onSuccess: async () => {
      setMergeToast(null);
      await invalidateAll();
    },
  });

  const keepSeparateMutation = useMutation({
    mutationFn: async (toast: MergeToastState) => {
      await updateListItem(token, toast.item.id, {
        quantidade: toast.quantidadeAnterior,
      });
      await addItemToList(token, lista.id, {
        nome: toast.item.produto_nome,
        quantidade: toast.quantidadeAdicionada,
        unidade_codigo: toast.item.unidade_codigo,
        categoria_id: toast.item.categoria_id,
        forcar_novo: true,
      });
    },
    onSuccess: async () => {
      setMergeToast(null);
      await invalidateAll();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => deleteListItem(token, itemId),
    onSuccess: invalidateAll,
    onError: (err) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível remover o item.",
      );
    },
  });

  function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const cleaned = itemName.trim();
    if (!cleaned || isReadOnly || addMutation.isPending) return;
    addMutation.mutate({ nome: cleaned });
  }

  function handleSelectSuggestion(suggestion: ProdutoSugestao) {
    if (isReadOnly || addMutation.isPending) return;
    addMutation.mutate({
      nome: suggestion.nome,
      categoria_id: suggestion.categoria_padrao_id,
      unidade_codigo: suggestion.unidade_padrao_codigo,
    });
  }

  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);

  const { pendingItems, purchasedItems } = useMemo(() => {
    const pending: ItemLista[] = [];
    const purchased: ItemLista[] = [];
    for (const item of items) {
      if (item.comprado) {
        purchased.push(item);
      } else {
        pending.push(item);
      }
    }
    return { pendingItems: pending, purchasedItems: purchased };
  }, [items]);

  const availableAisles = useMemo(() => {
    const map = new Map<
      number,
      { id: number; nome: string; ordem: number; count: number }
    >();
    for (const item of pendingItems) {
      const existing = map.get(item.categoria_id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.categoria_id, {
          id: item.categoria_id,
          nome: item.categoria_nome,
          ordem: item.categoria_ordem,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.ordem - b.ordem);
  }, [pendingItems]);

  const activeAisleFilter = useMemo(() => {
    if (selectedAisleId === null) return null;
    return availableAisles.some((a) => a.id === selectedAisleId)
      ? selectedAisleId
      : null;
  }, [availableAisles, selectedAisleId]);

  const visiblePendingItems = useMemo(() => {
    if (activeAisleFilter === null) return pendingItems;
    return pendingItems.filter((i) => i.categoria_id === activeAisleFilter);
  }, [pendingItems, activeAisleFilter]);

  const groupedPendingByAisle = useMemo(() => {
    const map = new Map<
      number,
      { id: number; nome: string; ordem: number; items: ItemLista[] }
    >();
    for (const item of visiblePendingItems) {
      const group = map.get(item.categoria_id);
      if (group) {
        group.items.push(item);
      } else {
        map.set(item.categoria_id, {
          id: item.categoria_id,
          nome: item.categoria_nome,
          ordem: item.categoria_ordem,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.ordem - b.ordem);
  }, [visiblePendingItems]);

  const orderedPendingByInsertion = useMemo(
    () =>
      [...visiblePendingItems].sort(
        (a, b) => a.ordem_insercao - b.ordem_insercao,
      ),
    [visiblePendingItems],
  );

  const suggestions = autocompleteQuery.data ?? [];
  const showSuggestions =
    dropdownOpen &&
    !isReadOnly &&
    debouncedQuery.length >= 1 &&
    suggestions.length > 0;

  const showEditControls = !isReadOnly && (!canCheckInMarket || editInMarket);
  const participantNames = lista.participantes_compra
    .map((p) => p.nome_exibicao)
    .join(", ");
  const progressPercent =
    items.length > 0
      ? Math.round((purchasedItems.length / items.length) * 100)
      : 0;

  function handleFinishClick() {
    if (pendingItems.length === 0) {
      directCompleteMutation.mutate();
    } else {
      setCompleteDialogOpen(true);
    }
  }

  return (
    <div className="space-y-5 pb-28">
      {isShopping && (
        <div className="space-y-2.5 rounded-2xl border border-primary/30 bg-card/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <span className="font-sans text-sm font-bold text-primary tabular-nums">
                No carrinho: {purchasedItems.length} de {items.length} (
                {progressPercent}%)
              </span>
              {participantNames && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>No mercado: {participantNames}</span>
                </p>
              )}
            </div>

            {canCheckInMarket ? (
              <div className="flex items-center gap-2">
                {wakeLock.isActive && (
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
                    <AnimatedIconSwap stateKey="wakelock-on">
                      <Smartphone className="h-3.5 w-3.5" />
                    </AnimatedIconSwap>
                    Tela ativa
                  </span>
                )}

                <ToggleSquashButton
                  active={editInMarket}
                  onClick={() => setEditInMarket((prev) => !prev)}
                  className="px-3 text-xs"
                >
                  <AnimatedIconSwap
                    stateKey={editInMarket ? "focus-mode" : "edit-mode"}
                  >
                    {editInMarket ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Pencil className="h-4 w-4" />
                    )}
                  </AnimatedIconSwap>
                  <span>{editInMarket ? "Focar na compra" : "Editar itens"}</span>
                </ToggleSquashButton>
              </div>
            ) : (
              <span className="rounded-full bg-surface-elevated px-3 py-1 text-xs font-semibold text-muted-foreground">
                Acompanhando de casa
              </span>
            )}
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-background">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {!canCheckInMarket && (
            <p className="text-xs text-muted-foreground">
              Você ainda pode adicionar novos itens ou editar/remover os itens
              que você mesmo colocou.
            </p>
          )}
        </div>
      )}

      {!isReadOnly && (
        <div className="relative">
          <form onSubmit={handleQuickAdd} className="flex gap-2">
            <Input
              ref={inputRef}
              value={itemName}
              onChange={(e) => {
                setItemName(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => {
                setTimeout(() => setDropdownOpen(false), 160);
              }}
              placeholder={
                isShopping
                  ? "Lembrou de algo? Adicione rápido..."
                  : "Adicionar item rápido (ex.: Leite, Arroz...)"
              }
              maxLength={120}
              className="min-h-12 flex-1 bg-surface-elevated text-base shadow-2xs"
              aria-label="Adicionar item"
            />
            <Button
              type="submit"
              variant="cta"
              className="min-h-12 min-w-12 gap-1.5 px-4 text-base"
              disabled={!itemName.trim() || addMutation.isPending}
              aria-label="Confirmar adição"
            >
              {addMutation.isPending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Plus className="h-5 w-5 stroke-[2.5]" />
              )}
              <span className="hidden sm:inline">Adicionar</span>
            </Button>
          </form>

          {showSuggestions && (
            <ul className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-border bg-surface-elevated p-1.5 shadow-lg">
              {suggestions.map((sug) => (
                <li key={sug.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(sug);
                    }}
                    className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left transition-colors hover:bg-card/55"
                  >
                    <span className="font-sans text-base font-semibold text-foreground">
                      {sug.nome}
                    </span>
                    <span className="font-sans text-xs font-bold uppercase tracking-wider text-primary">
                      {sug.categoria_padrao_nome} ·{" "}
                      <span className="normal-case">
                        {sug.unidade_padrao_codigo}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-xs font-semibold text-destructive">
          {actionError}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-sans text-xs font-bold uppercase tracking-wider text-muted-foreground tabular-nums">
          {isShopping
            ? `${pendingItems.length} faltando`
            : `${items.length} ${items.length === 1 ? "item" : "itens"}`}
        </span>

        <SegmentedPillTabs<SortMode>
          layoutId={`list-sort-${lista.id}`}
          value={sortMode}
          onChange={setSortMode}
          options={[
            {
              value: "aisle",
              label: "Por Corredor",
              icon: <LayoutGrid className="h-4 w-4" />,
            },
            {
              value: "insertion",
              label: "Inserção",
              icon: <ListOrdered className="h-4 w-4" />,
            },
          ]}
          className="w-full sm:w-auto"
        />
      </div>

      {availableAisles.length > 1 && (
        <RubberBandRail ariaLabel="Filtro rápido por corredor">
          <button
            type="button"
            onClick={() => setSelectedAisleId(null)}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 font-sans text-xs font-bold uppercase tracking-wider transition-colors ${
              activeAisleFilter === null
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-card/80"
            }`}
          >
            <span>Todos</span>
            <span className="tabular-nums">({pendingItems.length})</span>
          </button>

          {availableAisles.map((aisle) => {
            const isSelected = activeAisleFilter === aisle.id;
            return (
              <button
                key={aisle.id}
                type="button"
                onClick={() =>
                  setSelectedAisleId(isSelected ? null : aisle.id)
                }
                className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 font-sans text-xs font-bold uppercase tracking-wider transition-colors ${
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-card/80"
                }`}
              >
                <span>{aisle.nome}</span>
                <span className="tabular-nums">({aisle.count})</span>
              </button>
            );
          })}
        </RubberBandRail>
      )}

      <SkeletonHandoff isLoading={itemsQuery.isLoading} rows={4}>
        {items.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
              <ShoppingBasket className="h-9 w-9 text-primary" />
              <p className="font-heading text-xl font-semibold text-foreground">
                Lista vazia
              </p>
              <p className="font-sans text-sm text-muted-foreground">
                {isReadOnly
                  ? "Esta compra foi concluída sem itens registrados."
                  : "Digite o primeiro produto acima para montar a lista."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {pendingItems.length === 0 && isShopping ? (
              <Card className="border-primary/35">
                <CardContent className="flex flex-col items-center gap-1.5 py-6 text-center">
                  <CheckCircle2 className="h-8 w-8 text-primary" />
                  <p className="font-heading text-xl font-semibold text-foreground">
                    Todos os itens já estão no carrinho!
                  </p>
                  {canCheckInMarket && (
                    <p className="text-sm text-muted-foreground">
                      Toque em &ldquo;Finalizar compra&rdquo; abaixo para
                      concluir.
                    </p>
                  )}
                </CardContent>
              </Card>
            ) : visiblePendingItems.length > 0 ? (
              <div className="space-y-5">
                {isReadOnly && (
                  <h2 className="font-sans text-xs font-bold uppercase tracking-wider text-destructive tabular-nums">
                    Não comprados ({visiblePendingItems.length})
                  </h2>
                )}

                {sortMode === "aisle" ? (
                  <div className="space-y-5">
                    {groupedPendingByAisle.map((group) => (
                      <section key={group.id} className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-primary">
                            {group.nome}
                          </h3>
                          <span className="rounded-full bg-primary/12 px-2 py-0.5 font-sans text-xs font-bold text-primary tabular-nums">
                            {group.items.length}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {group.items.map((item) => (
                            <ShoppingItemRow
                              key={item.id}
                              item={item}
                              showCategoryBadge={false}
                              canCheckInMarket={canCheckInMarket}
                              showEditControls={showEditControls}
                              editInMarket={editInMarket}
                              deleteDisabled={deleteMutation.isPending}
                              onToggleCheck={(next) =>
                                checkMutation.mutate({
                                  itemId: item.id,
                                  comprado: next,
                                })
                              }
                              onEdit={() => setEditingItem(item)}
                              onDelete={() => deleteMutation.mutate(item.id)}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {orderedPendingByInsertion.map((item) => (
                      <ShoppingItemRow
                        key={item.id}
                        item={item}
                        showCategoryBadge
                        canCheckInMarket={canCheckInMarket}
                        showEditControls={showEditControls}
                        editInMarket={editInMarket}
                        deleteDisabled={deleteMutation.isPending}
                        onToggleCheck={(next) =>
                          checkMutation.mutate({
                            itemId: item.id,
                            comprado: next,
                          })
                        }
                        onEdit={() => setEditingItem(item)}
                        onDelete={() => deleteMutation.mutate(item.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {purchasedItems.length > 0 && (
              <section className="space-y-3 rounded-2xl border border-border/80 bg-card p-3.5">
                <ToggleSquashButton
                  onClick={() => setCartExpanded((prev) => !prev)}
                  className="w-full justify-between border-transparent bg-background/55 px-3.5 hover:bg-background/80"
                >
                  <span className="flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-foreground tabular-nums">
                    <AnimatedIconSwap
                      stateKey={cartExpanded ? "expanded" : "collapsed"}
                    >
                      {cartExpanded ? (
                        <ChevronDown className="h-4 w-4 text-primary" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-primary" />
                      )}
                    </AnimatedIconSwap>
                    {isReadOnly
                      ? `Comprados (${purchasedItems.length})`
                      : `No Carrinho (${purchasedItems.length})`}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {cartExpanded ? "Recolher" : "Mostrar"}
                  </span>
                </ToggleSquashButton>

                {cartExpanded && (
                  <div className="space-y-2">
                    {purchasedItems.map((item) => (
                      <ShoppingItemRow
                        key={item.id}
                        item={item}
                        showCategoryBadge
                        canCheckInMarket={canCheckInMarket}
                        showEditControls={showEditControls}
                        editInMarket={editInMarket}
                        deleteDisabled={deleteMutation.isPending}
                        onToggleCheck={(next) =>
                          checkMutation.mutate({
                            itemId: item.id,
                            comprado: next,
                          })
                        }
                        onEdit={() => setEditingItem(item)}
                        onDelete={() => deleteMutation.mutate(item.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </SkeletonHandoff>

      {canCheckInMarket && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="hidden text-xs font-semibold text-muted-foreground tabular-nums sm:block">
              {pendingItems.length === 0
                ? "Nenhum item pendente"
                : `${pendingItems.length} ${
                    pendingItems.length === 1
                      ? "item pendente"
                      : "itens pendentes"
                  }`}
            </div>
            <Button
              type="button"
              variant="cta"
              className="min-h-12 w-full gap-2 text-base sm:w-auto sm:min-w-56"
              disabled={directCompleteMutation.isPending}
              onClick={handleFinishClick}
            >
              {directCompleteMutation.isPending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
              Finalizar compra
            </Button>
          </div>
        </div>
      )}

      {editingItem && (
        <ItemDetailDialog
          key={`${editingItem.id}-${editingItem.atualizado_em}`}
          open
          onOpenChange={(open) => {
            if (!open) setEditingItem(null);
          }}
          token={token}
          familiaId={lista.familia_id}
          listaId={lista.id}
          item={editingItem}
          categories={categories}
          units={units}
        />
      )}

      <CompleteListDialog
        open={completeDialogOpen}
        onOpenChange={setCompleteDialogOpen}
        token={token}
        lista={lista}
        missingCount={pendingItems.length}
        onCompleted={() => router.push("/")}
      />

      {mergeToast && (
        <div
          className={`fixed inset-x-0 z-30 mx-auto max-w-lg px-4 ${
            canCheckInMarket ? "bottom-20" : "bottom-4"
          }`}
        >
          <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-surface-elevated p-4 shadow-lg sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm text-foreground">
                <strong>{mergeToast.item.produto_nome}</strong> já estava na
                lista (somado para{" "}
                <strong className="text-primary tabular-nums">
                  {formatQuantity(
                    mergeToast.item.quantidade,
                    mergeToast.item.unidade_codigo,
                  )}
                </strong>
                ).
              </p>
              <button
                type="button"
                onClick={() => setMergeToast(null)}
                className="flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground sm:hidden"
                aria-label="Fechar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {mergeToast.item.pode_editar && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-12 text-xs"
                    disabled={
                      undoMergeMutation.isPending ||
                      keepSeparateMutation.isPending
                    }
                    onClick={() => undoMergeMutation.mutate(mergeToast)}
                  >
                    Desfazer
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="min-h-12 text-xs"
                    disabled={
                      undoMergeMutation.isPending ||
                      keepSeparateMutation.isPending
                    }
                    onClick={() => keepSeparateMutation.mutate(mergeToast)}
                  >
                    Manter separado
                  </Button>
                </>
              )}
              <button
                type="button"
                onClick={() => setMergeToast(null)}
                className="hidden h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground sm:inline-flex"
                aria-label="Fechar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
