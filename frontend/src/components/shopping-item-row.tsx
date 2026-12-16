"use client";

import { cn } from "cn";
import { Pencil } from "lucide-react";

import {
  ConfirmPulseCheckbox,
  HoldToConfirmButton,
  ToggleSquashButton,
} from "@/components/motion";
import { formatQuantity, type ItemLista } from "@/lib/items-api";

interface ShoppingItemRowProps {
  item: ItemLista;
  showCategoryBadge: boolean;
  canCheckInMarket: boolean;
  showEditControls: boolean;
  editInMarket: boolean;
  onToggleCheck: (nextChecked: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  deleteDisabled?: boolean;
}

/**
 * Linha de item da lista unificando hierarquia Nunito + Ciano (tabular-nums),
 * Pulse de confirmar no check e HoldToConfirmButton na exclusão (>= 48x48px).
 */
export function ShoppingItemRow({
  item,
  showCategoryBadge,
  canCheckInMarket,
  showEditControls,
  editInMarket,
  onToggleCheck,
  onEdit,
  onDelete,
  deleteDisabled = false,
}: ShoppingItemRowProps) {
  const isTemp = item.id.startsWith("temp-");
  const canTapRowToCheck = canCheckInMarket && !editInMarket && !isTemp;

  return (
    <div
      onClick={
        canTapRowToCheck ? () => onToggleCheck(!item.comprado) : undefined
      }
      role={canTapRowToCheck ? "button" : undefined}
      tabIndex={canTapRowToCheck ? 0 : undefined}
      onKeyDown={
        canTapRowToCheck
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onToggleCheck(!item.comprado);
              }
            }
          : undefined
      }
      className={cn(
        "flex min-h-14 items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 transition-colors",
        item.comprado
          ? "border-border/70 bg-surface-elevated/65"
          : "border-border/80 bg-surface-elevated",
        canTapRowToCheck &&
          "cursor-pointer select-none active:bg-card/85",
      )}
    >
      {canCheckInMarket && (
        <ConfirmPulseCheckbox
          checked={item.comprado}
          disabled={isTemp}
          ariaLabel={
            item.comprado
              ? `Desmarcar ${item.produto_nome}`
              : `Marcar ${item.produto_nome} como comprado`
          }
          onCheckedChange={onToggleCheck}
        />
      )}

      <div className="min-w-0 flex-1 py-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span
            className={cn(
              "font-sans text-base font-semibold text-foreground",
              item.comprado && "text-muted-foreground line-through",
            )}
          >
            {item.produto_nome}
          </span>

          <span
            className={cn(
              "rounded-lg px-2 py-0.5 font-sans text-sm font-bold tabular-nums",
              item.comprado
                ? "bg-background/70 text-muted-foreground"
                : "bg-primary/12 text-primary",
            )}
          >
            {formatQuantity(item.quantidade, item.unidade_codigo)}
          </span>

          {showCategoryBadge && (
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-sans text-xs font-bold uppercase tracking-wider text-primary">
              {item.categoria_nome}
            </span>
          )}
        </div>

        {item.observacao && (
          <p className="mt-0.5 truncate font-sans text-[13px] font-normal text-muted-foreground">
            {item.observacao}
          </p>
        )}
      </div>

      {showEditControls && item.pode_editar && (
        <div
          className="flex shrink-0 items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <ToggleSquashButton
            aria-label={`Editar ${item.produto_nome}`}
            disabled={isTemp}
            onClick={onEdit}
            className="h-12 w-12 px-0"
          >
            <Pencil className="h-4 w-4" />
          </ToggleSquashButton>

          <HoldToConfirmButton
            ariaLabel={`Segure para remover ${item.produto_nome}`}
            disabled={isTemp || deleteDisabled}
            onConfirm={onDelete}
          />
        </div>
      )}
    </div>
  );
}
