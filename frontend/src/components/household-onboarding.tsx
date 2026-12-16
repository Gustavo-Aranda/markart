"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Home, KeyRound, Loader2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import {
  ACTIVE_HOUSEHOLD_STORAGE_KEY,
  createHousehold,
  joinHousehold,
  type Familia,
} from "@/lib/households-api";

interface HouseholdOnboardingProps {
  token: string;
  onSelectHousehold: (familia: Familia) => void;
}

export function HouseholdOnboarding({
  token,
  onSelectHousehold,
}: HouseholdOnboardingProps) {
  const queryClient = useQueryClient();
  const [familyName, setFamilyName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (nome: string) => createHousehold(token, nome),
    onSuccess: async (familia) => {
      window.localStorage.setItem(ACTIVE_HOUSEHOLD_STORAGE_KEY, familia.id);
      await queryClient.invalidateQueries({ queryKey: ["households"] });
      onSelectHousehold(familia);
    },
    onError: (err) => {
      setCreateError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível criar a família.",
      );
    },
  });

  const joinMutation = useMutation({
    mutationFn: (codigo: string) => joinHousehold(token, codigo),
    onSuccess: async (result) => {
      window.localStorage.setItem(
        ACTIVE_HOUSEHOLD_STORAGE_KEY,
        result.familia.id,
      );
      await queryClient.invalidateQueries({ queryKey: ["households"] });
      onSelectHousehold(result.familia);
    },
    onError: (err) => {
      setJoinError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível entrar com esse código.",
      );
    },
  });

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    const cleaned = familyName.trim();
    if (!cleaned) {
      setCreateError("Informe o nome da sua família.");
      return;
    }
    setCreateError(null);
    createMutation.mutate(cleaned);
  }

  function handleJoin(event: FormEvent) {
    event.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) {
      setJoinError("Informe o código de convite.");
      return;
    }
    setJoinError(null);
    joinMutation.mutate(cleaned);
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="space-y-1 text-center sm:text-left">
        <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Conecte-se a uma família
        </h2>
        <p className="text-sm text-muted-foreground">
          Para começar a criar listas compartilhadas, crie um grupo familiar ou
          entre usando o código enviado por alguém da sua casa.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Home className="h-5 w-5" />
            </div>
            <CardTitle>Criar nova família</CardTitle>
            <CardDescription>
              Crie o espaço da sua casa e convide outras pessoas depois.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <Input
                placeholder="Ex.: Casa dos Silva"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                maxLength={100}
                className="min-h-12 text-base"
                disabled={createMutation.isPending}
              />
              {createError && (
                <p className="text-xs font-semibold text-destructive">
                  {createError}
                </p>
              )}
              <Button
                type="submit"
                variant="cta"
                className="min-h-12 w-full gap-2"
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Criar família
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-elevated text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <CardTitle>Entrar com código</CardTitle>
            <CardDescription>
              Recebeu um código de convite? Digite abaixo para participar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleJoin} className="space-y-3">
              <Input
                placeholder="Ex.: ABCD2345"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                maxLength={16}
                className="min-h-12 text-base font-bold uppercase tracking-wider tabular-nums"
                disabled={joinMutation.isPending}
              />
              {joinError && (
                <p className="text-xs font-semibold text-destructive">
                  {joinError}
                </p>
              )}
              <Button
                type="submit"
                variant="outline"
                className="min-h-12 w-full gap-2"
                disabled={joinMutation.isPending}
              >
                {joinMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                Entrar na família
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
