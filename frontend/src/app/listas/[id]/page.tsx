"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Infinity as InfinityIcon,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { fetchListDetail, formatPlannedDate } from "@/lib/lists-api";
import { useAuth } from "@/providers/auth-provider";

function ListDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { session, accessToken, isLoading: authLoading } = useAuth();
  const listaId = typeof params?.id === "string" ? params.id : "";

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

  if (authLoading || !session || listQuery.isLoading) {
    return (
      <main className="flex flex-1 items-center justify-center p-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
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
            className: "w-fit gap-2",
          })}
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar aos carrinhos
        </Link>
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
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
            className: "min-h-11 gap-2 px-3",
          })}
        >
          <ArrowLeft className="h-4 w-4" />
          Carrinhos
        </Link>

        {lista.status === "concluida" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Concluída (somente leitura)
          </span>
        )}
        {lista.status === "em_andamento" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">
            <ShoppingBag className="h-3.5 w-3.5" />
            Em Andamento
          </span>
        )}
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{lista.titulo}</h1>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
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
            {lista.itens_comprados}/{lista.total_itens} itens comprados
          </span>
        </div>
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-base">
            Itens do carrinho (Etapa 4)
          </CardTitle>
          <CardDescription>
            Na Etapa 4 vamos adicionar aqui a entrada rápida contínua, o
            autocompletar inteligente por família e o agrupamento por corredor.
          </CardDescription>
        </CardHeader>
      </Card>
    </main>
  );
}

export default function ListDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-4">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </main>
      }
    >
      <ListDetailContent />
    </Suspense>
  );
}
