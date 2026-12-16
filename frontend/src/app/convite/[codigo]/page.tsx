"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2, Users } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/lib/api-client";
import {
  ACTIVE_HOUSEHOLD_STORAGE_KEY,
  joinHousehold,
} from "@/lib/households-api";
import { useAuth } from "@/providers/auth-provider";

function InviteContent() {
  const params = useParams<{ codigo: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, accessToken, isLoading } = useAuth();

  const rawCode = typeof params?.codigo === "string" ? params.codigo : "";
  const codigo = decodeURIComponent(rawCode).trim().toUpperCase();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const joinMutation = useMutation({
    mutationFn: async () => {
      if (!accessToken) {
        throw new Error("Você precisa estar autenticado para aceitar o convite.");
      }
      return joinHousehold(accessToken, codigo);
    },
    onSuccess: async (result) => {
      window.localStorage.setItem(
        ACTIVE_HOUSEHOLD_STORAGE_KEY,
        result.familia.id,
      );
      await queryClient.invalidateQueries({ queryKey: ["households"] });
      router.replace("/");
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Não foi possível validar o convite.");
      }
    },
  });

  if (isLoading) {
    return (
      <main className="flex flex-1 items-center justify-center p-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Users className="h-6 w-6" />
          </div>
          <CardTitle className="font-heading text-2xl font-bold">
            Convite para Família
          </CardTitle>
          <CardDescription>
            Você recebeu um convite para compartilhar listas de compras no
            Markart.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-xl border border-border/80 bg-surface-elevated p-3.5 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Código do convite
            </p>
            <p className="mt-1 font-sans text-xl font-bold tracking-widest text-foreground tabular-nums">
              {codigo || "---"}
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
              {errorMessage}
            </div>
          )}

          {!session ? (
            <div className="space-y-3">
              <p className="text-center text-sm text-muted-foreground">
                Entre com seu e-mail ou conta Google para aceitar o convite.
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(`/convite/${codigo}`)}`}
                className={buttonVariants({
                  variant: "cta",
                  className: "min-h-12 w-full gap-2 text-base",
                })}
              >
                Entrar para aceitar convite
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              <Button
                type="button"
                variant="cta"
                className="min-h-12 w-full gap-2 text-base"
                disabled={!codigo || joinMutation.isPending}
                onClick={() => {
                  setErrorMessage(null);
                  joinMutation.mutate();
                }}
              >
                {joinMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Entrar nesta família
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-12 w-full"
                onClick={() => router.replace("/")}
              >
                Voltar para o início
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-4">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </main>
      }
    >
      <InviteContent />
    </Suspense>
  );
}
