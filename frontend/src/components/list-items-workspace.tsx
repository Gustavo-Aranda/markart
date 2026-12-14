"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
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
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { CompleteListDialog } from "@/components/complete-list-dialog";
import { ItemDetailDialog } from "@/components/item-detail-dialog";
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
  const [editingItem, setEditingItem] = useState<ItemLista | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mergeToast, setMergeToast] = useState<MergeToastState | null>(null);
  const [cartExpanded, setCartExpanded] = useState(true);
  const [editInMarket, setEditInMarket] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);

  const isShopping = lista.status === "em_andamento";
  const isReadOnly = lista.status === "concluida";

  // RNF05: mantém a tela ativa durante o modo "Ida ao Mercado"
  const wakeLock = useWakeLock(isShopping);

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

  // RF10 + RN07: check idempotente com atualização otimista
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

    const groupedPendingByAisle = useMemo(() => {
      const map = new Map<
        number,
        { id: number; nome: string; ordem: number; items: ItemLista[] }
      >();
        for (const item of pendingItems) {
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
  }, [pendingItems]);

  const orderedPendingByInsertion = useMemo(
    () =>
    [...pendingItems].sort((a, b) => a.ordem_insercao - b.ordem_insercao),
    [pendingItems],
  );

  const suggestions = autocompleteQuery.data ?? [];
  const showSuggestions =
  dropdownOpen &&
    !isReadOnly &&
    debouncedQuery.length >= 1 &&
    suggestions.length > 0;

  const showEditControls = !isReadOnly && (!isShopping || editInMarket);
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

  function renderItemRow(item: ItemLista, showCategoryBadge: boolean) {
    const isTemp = item.id.startsWith("temp-");
    const canTapRowToCheck = isShopping && !editInMarket && !isTemp;

    return (
      <div
        key={item.id}
        onClick={
          canTapRowToCheck
            ? () =>
              checkMutation.mutate({
                itemId: item.id,
                comprado: !item.comprado,
              })
            : undefined
        }
        role={canTapRowToCheck ? "button" : undefined}
        tabIndex={canTapRowToCheck ? 0 : undefined}
        onKeyDown={
          canTapRowToCheck
            ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                checkMutation.mutate({
                  itemId: item.id,
                  comprado: !item.comprado,
                });
              }
            }
            : undefined
        }
        className={`flex items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 transition-colors ${canTapRowToCheck
            ? "cursor-pointer select-none active:bg-accent/60"
            : ""
          }`}
      >
        {isShopping && (
          <button
            type="button"
            disabled={isTemp}
            aria-label={
              item.comprado
                ? `Desmarcar ${item.produto_nome}`
                : `Marcar ${item.produto_nome} como comprado`
            }
            onClick={(e) => {
              e.stopPropagation();
              checkMutation.mutate({
                itemId: item.id,
                comprado: !item.comprado,
              });
            }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors ${item.comprado
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-muted-foreground/50 bg-background"
                }`}
            >
              {item.comprado && <Check className="h-4 w-4 stroke-[3]" />}
            </span>
          </button>
        )}

        <div
          className={`min-w-0 flex-1 py-1 ${item.comprado ? "opacity-60 line-through" : ""
            }`}
        >
          <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium sm:text-base">
                {item.produto_nome}
              </span>
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground">
                {formatQuantity(item.quantidade, item.unidade_codigo)}
              </span>
              {showCategoryBadge && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  {item.categoria_nome}
                </span>
              )}
          </div>
          {item.observacao && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {item.observacao}
            </p>
          )}
        </div>

            {showEditControls && (
              <div
                className="flex shrink-0 items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11"
                  disabled={isTemp}
                  aria-label={`Editar ${item.produto_nome}`}
                  onClick={() => setEditingItem(item)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 text-destructive hover:text-destructive"
                  disabled={isTemp || deleteMutation.isPending}
                  aria-label={`Remover ${item.produto_nome}`}
                  onClick={() => deleteMutation.mutate(item.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        );
  }

        return (
          <div className="space-y-5 pb-28">
            {isShopping && (
              <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.04] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-primary">
                    No carrinho: {purchasedItems.length} de {items.length} (
                    {progressPercent}%)
                  </span>

                  <div className="flex items-center gap-2">
                    {wakeLock.isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <Smartphone className="h-3 w-3" />
                        Tela ativa
                      </span>
                    )}

                    <Button
                      type="button"
                      size="xs"
                      variant={editInMarket ? "default" : "outline"}
                      className="min-h-8 px-2.5 text-xs"
                      onClick={() => setEditInMarket((prev) => !prev)}
                    >
                      {editInMarket ? "Focar na compra" : "Editar itens"}
                    </Button>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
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
                    className="min-h-12 flex-1 text-base"
                    aria-label="Adicionar item"
                  />
                  <Button
                    type="submit"
                    className="min-h-12 min-w-12 gap-1.5 px-4"
                    disabled={!itemName.trim() || addMutation.isPending}
                    aria-label="Confirmar adição"
                  >
                    {addMutation.isPending ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Plus className="h-5 w-5" />
                    )}
                    <span className="hidden sm:inline">Adicionar</span>
                  </Button>
                </form>

                {showSuggestions && (
                  <ul className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1 shadow-md">
                    {suggestions.map((sug) => (
                      <li key={sug.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestion(sug);
                          }}
                          className="flex min-h-12 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                        >
                          <span className="font-medium">{sug.nome}</span>
                          <span className="text-xs text-muted-foreground">
                            {sug.categoria_padrao_nome} · {sug.unidade_padrao_codigo}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {actionError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                {actionError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {isShopping
                  ? `${pendingItems.length} faltando`
                  : `${items.length} ${items.length === 1 ? "item" : "itens"}`}
              </span>

              <div className="inline-flex rounded-lg border bg-muted/40 p-1">
                <Button
                  type="button"
                  size="sm"
                  variant={sortMode === "aisle" ? "default" : "ghost"}
                  className="min-h-9 gap-1.5 px-3 text-xs"
                  onClick={() => setSortMode("aisle")}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Corredores
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={sortMode === "insertion" ? "default" : "ghost"}
                  className="min-h-9 gap-1.5 px-3 text-xs"
                  onClick={() => setSortMode("insertion")}
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                  Ordem de inserção
                </Button>
              </div>
            </div>

            {itemsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Carregando itens...</span>
              </div>
            ) : items.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                  <ShoppingBasket className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">Lista vazia</p>
                  <p className="text-xs text-muted-foreground">
                    {isReadOnly
                      ? "Esta compra foi concluída sem itens registrados."
                      : "Digite o primeiro produto acima para montar a lista."}
                  </p>
                </CardContent>
              </Card>
                        ) : (
                        <div className="space-y-6">
                          {pendingItems.length === 0 && isShopping ? (
                            <Card className="border-emerald-500/40 bg-emerald-500/[0.04]">
                              <CardContent className="flex flex-col items-center gap-1.5 py-6 text-center">
                                <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                                <p className="text-sm font-semibold">
                                  Todos os itens já estão no carrinho!
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Toque em &ldquo;Finalizar compra&rdquo; abaixo para concluir.
                                </p>
                              </CardContent>
                            </Card>
                          ) : pendingItems.length > 0 ? (
                            <div className="space-y-5">
                              {isReadOnly && (
                <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Não comprados ({pendingItems.length})
                </h2>
              )}

              {sortMode === "aisle" ? (
                <div className="space-y-5">
                  {groupedPendingByAisle.map((group) => (
                    <section key={group.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.nome}
                        </h3>
                        <span className="text-xs text-muted-foreground">
                          {group.items.length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {group.items.map((item) => renderItemRow(item, false))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {orderedPendingByInsertion.map((item) =>
                    renderItemRow(item, true),
                  )}
                </div>
              )}
            </div>
                              ) : null}

                              {purchasedItems.length > 0 && (
                                <section className="space-y-2.5 border-t pt-4">
                                  <button
                                    type="button"
                                    onClick={() => setCartExpanded((prev) => !prev)}
                                    className="flex min-h-12 w-full items-center justify-between rounded-lg px-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                  >
                                    <span className="flex items-center gap-1.5">
                                      {cartExpanded ? (
                                        <ChevronDown className="h-4 w-4" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4" />
                                      )}
                                      {isReadOnly
                                        ? `Comprados (${purchasedItems.length})`
                                        : `No Carrinho (${purchasedItems.length})`}
                                    </span>
                                  <span className="text-[11px] font-normal normal-case">
                                    {cartExpanded ? "Recolher" : "Mostrar"}
                                  </span>
                                </button>

              {cartExpanded && (
                                <div className="space-y-2">
                                  {purchasedItems.map((item) => renderItemRow(item, true))}
                                </div>
                              )}
                            </section>
          )}
                        </div>
      )}

                          {isShopping && (
                            <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur">
                              <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                                <div className="hidden text-xs text-muted-foreground sm:block">
                                  {pendingItems.length === 0
                                    ? "Nenhum item pendente"
                                    : `${pendingItems.length} ${pendingItems.length === 1 ? "item pendente" : "itens pendentes"
                                    }`}
                                </div>
                                <Button
                                  type="button"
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
                                className={`fixed inset-x-0 z-30 mx-auto max-w-lg px-4 ${isShopping ? "bottom-20" : "bottom-4"
                                  }`}
                              >
                                <div className="flex flex-col gap-2 rounded-xl border bg-background p-3.5 shadow-lg sm:flex-row sm:items-center sm:justify-between">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-xs sm:text-sm">
                                      <strong>{mergeToast.item.produto_nome}</strong> já estava na
                                      lista (somado para{" "}
                                      <strong>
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
                                      className="text-muted-foreground hover:text-foreground sm:hidden"
                                      aria-label="Fechar aviso"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="min-h-10 text-xs"
                                      disabled={
                                        undoMergeMutation.isPending || keepSeparateMutation.isPending
                                      }
                                      onClick={() => undoMergeMutation.mutate(mergeToast)}
                                    >
                                      Desfazer
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="secondary"
                                      className="min-h-10 text-xs"
                                      disabled={
                                        undoMergeMutation.isPending || keepSeparateMutation.isPending
                                      }
                                      onClick={() => keepSeparateMutation.mutate(mergeToast)}
                                    >
                                      Manter separado
                                    </Button>
                                    <button
                                      type="button"
                                      onClick={() => setMergeToast(null)}
                                      className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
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
