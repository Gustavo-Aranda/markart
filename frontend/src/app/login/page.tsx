"use client";

import { Loader2, Mail, ShoppingCart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sanitizeRedirectPath } from "@/lib/households-api";
import { getSupabaseClient } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"));
  const { session, isLoading, isConfigured } = useAuth();

  const [email, setEmail] = useState("");
  const [submittingMagicLink, setSubmittingMagicLink] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && session) {
      router.replace(nextPath);
    }
  }, [isLoading, session, nextPath, router]);

  async function handleMagicLink(event: FormEvent) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setErrorMessage("Digite um e-mail válido.");
      return;
    }

    setErrorMessage(null);
    setSubmittingMagicLink(true);
    try {
      const supabase = getSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          emailRedirectTo: callbackUrl,
        },
      });
      if (error) {
        throw error;
      }
      setMagicLinkSentTo(normalizedEmail);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível enviar o link de acesso.",
      );
    } finally {
      setSubmittingMagicLink(false);
    }
  }

  async function handleGoogleLogin() {
    setErrorMessage(null);
    setSubmittingGoogle(true);
    try {
      const supabase = getSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });
      if (error) {
        throw error;
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível iniciar o login com Google.",
      );
      setSubmittingGoogle(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <CardTitle className="font-heading text-2xl font-bold">
            Entrar no Markart
          </CardTitle>
          <CardDescription>
            Acesse as listas de compras compartilhadas da sua família sem precisar
            de senha.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {!isConfigured && (
            <div className="rounded-xl border border-cta/45 bg-surface-elevated p-3 text-sm text-foreground">
              Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> para habilitar o login.
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
              {errorMessage}
            </div>
          )}

          {magicLinkSentTo ? (
            <div className="space-y-3 rounded-xl border border-primary/35 bg-surface-elevated p-4 text-sm text-foreground">
              <p className="font-bold text-primary">Link de acesso enviado!</p>
              <p>
                Enviamos um Magic Link para <strong>{magicLinkSentTo}</strong>.
                Abra o e-mail neste dispositivo para entrar automaticamente.
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-12 w-full"
                onClick={() => setMagicLinkSentTo(null)}
              >
                Usar outro e-mail
              </Button>
            </div>
          ) : (
            <form onSubmit={handleMagicLink} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="text-sm font-semibold text-foreground"
                >
                  E-mail
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-12 text-base"
                  disabled={!isConfigured || submittingMagicLink}
                  required
                />
              </div>

              <Button
                type="submit"
                variant="cta"
                className="min-h-12 w-full gap-2 text-base"
                disabled={!isConfigured || submittingMagicLink || submittingGoogle}
              >
                {submittingMagicLink ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Receber link por e-mail
              </Button>
            </form>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-border" />
            <span className="mx-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              ou
            </span>
            <div className="flex-grow border-t border-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="min-h-12 w-full gap-2 text-base"
            onClick={handleGoogleLogin}
            disabled={!isConfigured || submittingGoogle || submittingMagicLink}
          >
            {submittingGoogle ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4"
              >
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.5-1.73 4.4-5.27 4.4-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.81 4.21 14.7 3.3 12.18 3.3 7.21 3.3 3.18 7.36 3.18 12.6s4.03 9.3 9 9.3c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.14-1.51z"
                />
              </svg>
            )}
            Continuar com Google
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-4">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
