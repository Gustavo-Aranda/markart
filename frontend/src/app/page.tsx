"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  Loader2,
  LogOut,
  Palette,
  ShoppingCart,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { HouseholdManagerDialog } from "@/components/household-manager-dialog";
import { HouseholdOnboarding } from "@/components/household-onboarding";
import { ListsDashboard } from "@/components/lists-dashboard";
import { SkeletonHandoff } from "@/components/motion";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ACTIVE_HOUSEHOLD_STORAGE_KEY,
  fetchHouseholds,
  fetchMyProfile,
  type Familia,
} from "@/lib/households-api";
import { useAuth } from "@/providers/auth-provider";

export default function HomePage() {
  const router = useRouter();
  const {
    session,
    accessToken,
    isLoading: authLoading,
    isConfigured,
    signOut,
  } = useAuth();

  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(
    () =>
      typeof window !== "undefined"
        ? window.localStorage.getItem(ACTIVE_HOUSEHOLD_STORAGE_KEY)
        : null,
  );
  const [managerOpen, setManagerOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && isConfigured && !session) {
      router.replace("/login");
    }
  }, [authLoading, isConfigured, session, router]);

  const profileQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchMyProfile(accessToken!),
    enabled: Boolean(accessToken),
  });

  const householdsQuery = useQuery({
    queryKey: ["households"],
    queryFn: () => fetchHouseholds(accessToken!),
    enabled: Boolean(accessToken),
  });

  const households = useMemo(
    () => householdsQuery.data ?? [],
    [householdsQuery.data],
  );

  const activeHousehold = useMemo<Familia | null>(() => {
    if (households.length === 0) return null;
    if (selectedHouseholdId) {
      const found = households.find((h) => h.id === selectedHouseholdId);
      if (found) return found;
    }
    return households[0];
  }, [households, selectedHouseholdId]);

  function handleSelectHousehold(familia: Familia) {
    setSelectedHouseholdId(familia.id);
    window.localStorage.setItem(ACTIVE_HOUSEHOLD_STORAGE_KEY, familia.id);
  }

  if (!isConfigured) {
    return (
      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Configuração pendente do Supabase Auth</CardTitle>
            <CardDescription>
              Adicione <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> no ambiente do frontend
              para habilitar a autenticação.
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (authLoading || !session) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span>Verificando sessão...</span>
      </main>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <h1 className="font-heading text-lg font-bold tracking-tight text-primary">
                Markart
              </h1>
              <p className="text-xs text-muted-foreground">
                {profileQuery.data?.nome_exibicao ?? session.user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {activeHousehold && (
              <Button
                type="button"
                variant="outline"
                className="min-h-12 gap-1.5 px-3"
                onClick={() => setManagerOpen(true)}
              >
                <Users className="h-4 w-4 text-primary" />
                <span className="max-w-[115px] truncate font-heading font-semibold sm:max-w-[180px]">
                  {activeHousehold.nome}
                </span>
                <ChevronDown className="h-4 w-4 opacity-60" />
              </Button>
            )}

            <Link
              href="/design-system"
              aria-label="Design System e Micro-interações"
              title="Design System e Micro-interações"
              className={buttonVariants({
                variant: "ghost",
                size: "icon",
              })}
            >
              <Palette className="h-4 w-4 text-primary" />
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Sair"
              onClick={signOut}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6">
        <SkeletonHandoff isLoading={householdsQuery.isLoading} rows={3}>
          {householdsQuery.error ? (
            <Card className="mx-auto w-full max-w-md border-destructive/40">
              <CardHeader>
                <CardTitle className="text-destructive">
                  Erro ao carregar famílias
                </CardTitle>
                <CardDescription>
                  {householdsQuery.error instanceof Error
                    ? householdsQuery.error.message
                    : "Tente novamente em instantes."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12 w-full"
                  onClick={() => householdsQuery.refetch()}
                >
                  Tentar novamente
                </Button>
              </CardContent>
            </Card>
          ) : !activeHousehold ? (
            <HouseholdOnboarding
              token={accessToken!}
              onSelectHousehold={handleSelectHousehold}
            />
          ) : (
            <ListsDashboard token={accessToken!} familia={activeHousehold} />
          )}
        </SkeletonHandoff>
      </main>

      {activeHousehold && accessToken && (
        <HouseholdManagerDialog
          open={managerOpen}
          onOpenChange={setManagerOpen}
          token={accessToken}
          households={households}
          activeHousehold={activeHousehold}
          onSelectHousehold={handleSelectHousehold}
        />
      )}
    </div>
  );
}
