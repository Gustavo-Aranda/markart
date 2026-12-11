"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";

interface HealthResponse {
  status: string;
  database: string;
  environment: string;
}

export default function HomePage() {
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: () => apiFetch<HealthResponse>("/health"),
  });

  return (
    <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Markart — Ambiente Base</CardTitle>
          <CardDescription>
            Walking skeleton validando a conexão Frontend → FastAPI → Supabase
            PostgreSQL.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          {isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Consultando /api/health...</span>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-destructive">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Falha na conexão com a API</p>
                <p className="text-xs opacity-90">
                  {error instanceof Error ? error.message : "Erro desconhecido"}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-400">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Sistema operacional</span>
              </div>
              <dl className="grid grid-cols-2 gap-1 text-xs">
                <dt className="text-muted-foreground">API:</dt>
                <dd className="font-mono">{data?.status}</dd>
                <dt className="text-muted-foreground">Banco de Dados:</dt>
                <dd className="font-mono">{data?.database}</dd>
                <dt className="text-muted-foreground">Ambiente:</dt>
                <dd className="font-mono">{data?.environment}</dd>
              </dl>
            </div>
          )}
        </CardContent>

        <CardFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-12 w-full gap-2"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
            />
            Verificar conexão novamente
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
