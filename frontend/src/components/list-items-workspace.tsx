"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutGrid,
  ListOrdered,
  Loader2,
  Pencil,
  Plus,
  ShoppingBasket,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { ItemDetailDialog } from "@/components/item-detail-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import {
  addItemToList,
  autocompleteProducts,
  deleteListItem,
  fetchListItems,
  formatQuantity,
  updateListItem,
  type AddItemResult,
  type ItemLista,
  type ProdutoSugestao,
} from "@/lib/items-api";
import type { Categoria, ListaCompras, UnidadeMedida } from "@/lib/lists-api";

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
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [itemName, setItemName] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("aisle");
  const [editingItem, setEditingItem] = useState<ItemLista | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mergeToast, setMergeToast] = useState<MergeToastState | null>(null);

  const isReadOnly = lista.status === "concluida";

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

      const normalizedName = payload.nome.trim().replace(/\s+/g, " ").toLowerCase();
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

  const groupedByAisle = useMemo(() => {
    const map = new Map<
      number,
      { id: number; nome: string; ordem: number; items: ItemLista[] }
    >();
    for (const item of items) {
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
  }, [items]);

  const orderedByInsertion = useMemo(
    () =>
      [...items].sort((a, b) => a.ordem_insercao - b.ordem_insercao),
    [items],
  );

  const suggestions = autocompleteQuery.data ?? [];
  const showSuggestions =
    dropdownOpen && !isReadOnly && debouncedQuery.length >= 1 && suggestions.length > 0;

  function renderItemRow(item: ItemLista, showCategoryBadge: boolean) {
    return (
      <div
        key={item.id}
        className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5"
      >
        <div
          className={`min-w-0 flex-1 ${item.comprado ? "opacity-60 line-through" : ""}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-sm sm:text-base">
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

        {!isReadOnly && (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11"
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
              aria-label={`Remover ${item.produto_nome}`}
              disabled={deleteMutation.isPending}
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
    <div className="space-y-5 pb-24">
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
              placeholder="Adicionar item rápido (ex.: Leite, Arroz...)"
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
          {items.length} {items.length === 1 ? "item" : "itens"}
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
      ) : sortMode === "aisle" ? (
        <div className="space-y-5">
          {groupedByAisle.map((group) => (
            <section key={group.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.nome}
                </h2>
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
          {orderedByInsertion.map((item) => renderItemRow(item, true))}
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

      {mergeToast && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-lg px-4">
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
