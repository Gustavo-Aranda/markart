"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Infinity as InfinityIcon,
  Loader2,
  Play,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { ListItemsWorkspace } from "@/components/list-items-workspace";
import { MarkartSkeleton } from "@/components/motion";
import { StartShoppingDialog } from "@/components/start-shopping-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  fetchCategories,
  fetchListDetail,
  fetchUnits,
  formatPlannedDate,
} from "@/lib/lists-api";
import { useAuth } from "@/providers/auth-provider";

function ListDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { session, accessToken, isLoading: authLoading } = useAuth();
  const listaId = typeof params?.id === "string" ? params.id : "";
  const [startDialogOpen, setStartDialogOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !session) {
      router.replace(`/login?next=${encodeURIComponent(`/listas/${listaId}`)}`);
    }
  }, [authLoading, session, listaId, router]);

  const listQuery = useQuery({
    queryKey: ["list", listaId],
    queryFn: () => fetchListDetail(accessToken!, listaId),
    enabled: Boolean(accessToken && listaId),
  });

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => fetchCategories(accessToken!),
    enabled: Boolean(accessToken),
    staleTime: 1000 * 60 * 30,
  });

  const unitsQuery = useQuery({
    queryKey: ["units"],
    queryFn: () => fetchUnits(accessToken!),
    enabled: Boolean(accessToken),
    staleTime: 1000 * 60 * 30,
  });

  if (
    authLoading ||
    !session ||
    listQuery.isLoading ||
    categoriesQuery.isLoading ||
    unitsQuery.isLoading
  ) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
        <MarkartSkeleton rows={4} />
      </main>
    );
  }

  if (listQuery.error || !listQuery.data) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
        <Link
          href="/"
          className={buttonVariants({
            variant: "ghost",
            className: "min-h-12 w-fit gap-2",
          })}
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar aos carrinhos
        </Link>
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">
              Não foi possível carregar este carrinho
            </CardTitle>
            <CardDescription>
              {listQuery.error instanceof Error
                ? listQuery.error.message
                : "Lista não encontrada."}
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  const lista = listQuery.data;
  const formattedDate = formatPlannedDate(lista.data_prevista);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/"
          className={buttonVariants({
            variant: "ghost",
            className: "min-h-12 gap-2 px-3",
          })}
        >
          <ArrowLeft className="h-4 w-4" />
          Carrinhos
        </Link>

        {lista.status === "concluida" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Concluída (somente leitura)
          </span>
        )}
        {lista.status === "em_andamento" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            <ShoppingBag className="h-3.5 w-3.5" />
            Modo Ida ao Mercado
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            {lista.titulo}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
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
              {lista.itens_comprados}/{lista.total_itens} itens comprados
            </span>
          </div>
        </div>

        {lista.status === "ativa" && (
          <Button
            type="button"
            variant="cta"
            className="min-h-12 w-full gap-2 text-base sm:w-auto"
            onClick={() => setStartDialogOpen(true)}
          >
            <Play className="h-4 w-4 fill-current" />
            Ida ao Mercado
          </Button>
        )}
      </div>

      <ListItemsWorkspace
        token={accessToken!}
        lista={lista}
        categories={categoriesQuery.data ?? []}
        units={unitsQuery.data ?? []}
      />

      {lista.status === "ativa" && (
        <StartShoppingDialog
          open={startDialogOpen}
          onOpenChange={setStartDialogOpen}
          token={accessToken!}
          currentUserId={session.user.id}
          lista={lista}
        />
      )}
    </main>
  );
}

export default function ListDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-4">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </main>
      }
    >
      <ListDetailContent />
    </Suspense>
  );
}
