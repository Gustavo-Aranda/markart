"use client";

import { Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sanitizeRedirectPath } from "@/lib/households-api";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"));
  const code = searchParams.get("code");
  const authError = searchParams.get("error_description") || searchParams.get("error");
  const [errorMessage, setErrorMessage] = useState<string | null>(authError);

  useEffect(() => {
    if (authError || !isSupabaseConfigured) {
      return;
    }

    let cancelled = false;

    async function completeAuth() {
      const supabase = getSupabaseClient();
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          await supabase.auth.getSession();
        }
        if (!cancelled) {
          router.replace(nextPath);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Falha ao concluir a autenticação.",
          );
        }
      }
    }

    completeAuth();
    return () => {
      cancelled = true;
    };
  }, [authError, code, nextPath, router]);

  if (errorMessage) {
    return (
      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Não foi possível entrar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-destructive">{errorMessage}</p>
            <Button
              type="button"
              className="min-h-12 w-full"
              onClick={() => router.replace("/login")}
            >
              Voltar para o login
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin" />
      <span>Finalizando sua autenticação...</span>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-4">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </main>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
