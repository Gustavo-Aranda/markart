"use client";

import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Layers,
  LayoutGrid,
  ListOrdered,
  Palette,
  Play,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Type,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  AnimatedIconSwap,
  ConfirmPulseCheckbox,
  HoldToConfirmButton,
  RubberBandRail,
  SegmentedPillTabs,
  SkeletonHandoff,
  STAGE_BACKDROP_COLOR,
  ToggleSquashButton,
} from "@/components/motion";
import { ShoppingItemRow } from "@/components/shopping-item-row";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ItemLista } from "@/lib/items-api";

interface ColorSwatch {
  name: string;
  hex: string;
  token: string;
  role: string;
  sampleBg: string;
  sampleFg: string;
  contrastNote: string;
}

const COLOR_SWATCHES: ColorSwatch[] = [
  {
    name: "Ciano",
    hex: "#0D6073",
    token: "--primary",
    role: "Cabeçalhos, badges de corredor, links, quantidades e estados ativos.",
    sampleBg: "bg-primary",
    sampleFg: "text-primary-foreground",
    contrastNote: "~7.1:1 AAA sobre #F7F4EE",
  },
  {
    name: "Verde Cacto",
    hex: "#403D1D",
    token: "--foreground / --ink",
    role: "Texto principal, títulos, nomes de produtos e ícones escuros.",
    sampleBg: "bg-foreground",
    sampleFg: "text-background",
    contrastNote: "~10.4:1 AAA sobre #F7F4EE | ~7.2:1 AAA sobre #D9CAB0",
  },
  {
    name: "Bege",
    hex: "#D9CAB0",
    token: "--card / --surface",
    role: 'Superfície de cards, chips inativos e seção recolhível "No Carrinho".',
    sampleBg: "bg-card border border-border",
    sampleFg: "text-foreground",
    contrastNote: "Contraste de superfície sobre #F7F4EE",
  },
  {
    name: "Off-White Quente",
    hex: "#F7F4EE",
    token: "--background",
    role: "Plano de fundo base de todas as telas.",
    sampleBg: "bg-background border border-border",
    sampleFg: "text-foreground",
    contrastNote: "Base luminosa anti-reflexo no mercado",
  },
  {
    name: "Superfície Elevada",
    hex: "#FFFFFF",
    token: "--surface-elevated / --popover",
    role: "Input de adição rápida, modais, drawers e menu de autocompletar.",
    sampleBg: "bg-surface-elevated border border-border",
    sampleFg: "text-foreground",
    contrastNote: "Elevação clara sobre Bege #D9CAB0",
  },
  {
    name: "Muted Cacto",
    hex: "#6E6A4F",
    token: "--muted-foreground",
    role: "Textos auxiliares, placeholders, notas e itens riscados no carrinho.",
    sampleBg: "bg-[#6E6A4F]",
    sampleFg: "text-white",
    contrastNote: ">= 4.5:1 AA sobre fundo claro e Bege",
  },
  {
    name: "Laranja CTA",
    hex: "#D96725",
    token: "--cta",
    role: 'CTAs principais ("+ Adicionar" e iniciar "Ida ao Mercado").',
    sampleBg: "bg-cta",
    sampleFg: "text-cta-foreground font-bold",
    contrastNote: "~3.5:1 — texto sempre Bold (700) ou >= 18px",
  },
  {
    name: "Caqui / Terracota",
    hex: "#D95829",
    token: "--destructive",
    role: "Preenchimento progressivo de Segurar para confirmar e :active do CTA.",
    sampleBg: "bg-destructive",
    sampleFg: "text-destructive-foreground font-bold",
    contrastNote: "Feedback tátil intencional sem alarme",
  },
];

const INITIAL_DEMO_ITEMS: ItemLista[] = [
  {
    id: "demo-1",
    lista_id: "showcase",
    produto_id: "prod-1",
    produto_nome: "Banana Prata",
    categoria_id: 1,
    categoria_nome: "Hortifruti",
    categoria_ordem: 1,
    unidade_codigo: "kg",
    quantidade: 1.5,
    observacao: "Mais verdes para durar a semana",
    comprado: false,
    ordem_insercao: 1,
    adicionado_por: "demo",
    pode_editar: true,
    comprado_por: null,
    comprado_em: null,
    criado_em: "2026-12-16T12:00:00Z",
    atualizado_em: "2026-12-16T12:00:00Z",
  },
  {
    id: "demo-2",
    lista_id: "showcase",
    produto_id: "prod-2",
    produto_nome: "Leite Integral",
    categoria_id: 3,
    categoria_nome: "Laticínios",
    categoria_ordem: 3,
    unidade_codigo: "L",
    quantidade: 2,
    observacao: "Sem lactose se estiver em conta",
    comprado: false,
    ordem_insercao: 2,
    adicionado_por: "demo",
    pode_editar: true,
    comprado_por: null,
    comprado_em: null,
    criado_em: "2026-12-16T12:01:00Z",
    atualizado_em: "2026-12-16T12:01:00Z",
  },
  {
    id: "demo-3",
    lista_id: "showcase",
    produto_id: "prod-3",
    produto_nome: "Café Torrado e Moído",
    categoria_id: 4,
    categoria_nome: "Mercearia",
    categoria_ordem: 4,
    unidade_codigo: "g",
    quantidade: 500,
    observacao: null,
    comprado: true,
    ordem_insercao: 3,
    adicionado_por: "demo",
    pode_editar: true,
    comprado_por: "demo",
    comprado_em: "2026-12-16T12:05:00Z",
    criado_em: "2026-12-16T12:02:00Z",
    atualizado_em: "2026-12-16T12:05:00Z",
  },
];

const CORRIDORS = [
  "Todos",
  "Hortifruti",
  "Açougue",
  "Laticínios",
  "Mercearia",
  "Limpeza",
  "Higiene",
  "Outros",
];

export default function DesignSystemShowcasePage() {
  // #1 Crossfade icon com blur
  const [inviteCopied, setInviteCopied] = useState(false);

  // #2 Toggle squash
  const [squashActive, setSquashActive] = useState(false);
  const [tapCount, setTapCount] = useState(0);

  // #3 Hold to confirm
  const [holdDeleted, setHoldDeleted] = useState(false);

  // #4 Pulse de confirmar + No Carrinho
  const [demoItems, setDemoItems] = useState<ItemLista[]>(INITIAL_DEMO_ITEMS);
  const [standaloneChecked, setStandaloneChecked] = useState(false);
  const [cartExpanded, setCartExpanded] = useState(true);

  // #5 Tap pill glide
  const [statusTab, setStatusTab] = useState<
    "em_andamento" | "ativa" | "concluida"
  >("em_andamento");
  const [sortTab, setSortTab] = useState<"corredor" | "insercao">("corredor");

  // #6 Skeleton handoff
  const [simulatingLoad, setSimulatingLoad] = useState(false);

  // #7 Rubber band rail
  const [selectedCorridor, setSelectedCorridor] = useState("Todos");

  // #8 Stage the focus
  const [stageModalOpen, setStageModalOpen] = useState(false);

  function triggerInviteCopy() {
    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 1800);
  }

  function triggerSkeletonReplay() {
    setSimulatingLoad(true);
    setTimeout(() => setSimulatingLoad(false), 1200);
  }

  function toggleDemoItem(id: string, nextChecked: boolean) {
    setDemoItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, comprado: nextChecked } : item,
      ),
    );
  }

  function removeDemoItem(id: string) {
    setDemoItems((prev) => prev.filter((item) => item.id !== id));
  }

  const pendingDemoItems = demoItems.filter((i) => !i.comprado);
  const checkedDemoItems = demoItems.filter((i) => i.comprado);

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 w-full max-w-4xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-bold leading-tight text-foreground">
                Markart Design System
              </h1>
              <p className="text-xs font-semibold text-primary">
                Paleta, Tipografia &amp; 8 Micro-interações
              </p>
            </div>
          </div>

          <Link
            href="/"
            className={buttonVariants({
              variant: "outline",
              className: "min-h-12 gap-2",
            })}
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao app
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 p-4 pb-16 sm:p-6">
        {/* Seção 1 — Paleta Oficial */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-2xl font-bold text-foreground">
              1. Tokens de Cores &amp; Superfícies
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Paleta orgânica e acolhedora calibrada para leitura rápida com uma
            mão sob iluminação intensa de supermercado.
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COLOR_SWATCHES.map((swatch) => (
              <div
                key={swatch.name}
                className="flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-surface-elevated shadow-2xs"
              >
                <div
                  className={`flex h-20 items-end justify-between p-3 ${swatch.sampleBg} ${swatch.sampleFg}`}
                >
                  <span className="font-heading text-base font-semibold">
                    {swatch.name}
                  </span>
                  <span className="rounded-md bg-black/15 px-2 py-0.5 font-sans text-xs font-bold tabular-nums">
                    {swatch.hex}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                  <div className="space-y-1">
                    <code className="text-xs font-bold text-primary">
                      {swatch.token}
                    </code>
                    <p className="text-xs leading-relaxed text-foreground">
                      {swatch.role}
                    </p>
                  </div>
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    {swatch.contrastNote}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Regras de Contraste em Botões (Alvos 48px)</CardTitle>
              <CardDescription>
                Laranja CTA (#D96725) sempre com texto Bold (700) e estado
                :active em Caqui (#D95829), sem posicionar ambos estáticos lado
                a lado.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="cta" className="gap-2">
                <Plus className="h-4 w-4" />
                Adicionar item
              </Button>
              <Button type="button" variant="cta" className="gap-2">
                <Play className="h-4 w-4 fill-current" />
                Ida ao Mercado
              </Button>
              <Button type="button" variant="default">
                Ação Primária Ciano
              </Button>
              <Button type="button" variant="outline">
                Superfície Elevada
              </Button>
            </CardContent>
          </Card>
        </section>

        {/* Seção 2 — Tipografia */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Type className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-2xl font-bold text-foreground">
              2. Tipografia (Fraunces + Nunito) &amp; Regras de Mercado
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Escala Tipográfica Oficial</CardTitle>
                <CardDescription>
                  Fraunces para identidade calorosa; Nunito para leitura
                  instantânea na lista.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 rounded-xl bg-surface-elevated p-4">
                <div className="space-y-0.5 border-b border-border/60 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Fraunces · 24px Bold (1.5rem)
                  </span>
                  <p className="font-heading text-2xl font-bold leading-tight text-foreground">
                    Família Oliveira — Compras do Mês
                  </p>
                </div>

                <div className="space-y-0.5 border-b border-border/60 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Fraunces · 20px SemiBold (1.25rem)
                  </span>
                  <p className="font-heading text-xl font-semibold leading-snug text-foreground">
                    Churrasco de Domingo
                  </p>
                </div>

                <div className="space-y-1 border-b border-border/60 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Hortifruti · Cabeçalho de Corredor (Nunito 12px Bold)
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-sans text-base font-semibold text-foreground">
                      Tomate Italiano Maduro
                    </span>
                    <span className="rounded-lg bg-primary/12 px-2 py-0.5 font-sans text-sm font-bold text-primary tabular-nums">
                      1.25 kg
                    </span>
                  </div>
                  <p className="font-sans text-[13px] font-normal text-muted-foreground">
                    Preferir os mais firmes para salada
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="showcase-input"
                    className="text-xs font-bold uppercase tracking-wider text-primary"
                  >
                    Input &gt;= 16px (Anti-zoom iOS Safari · min-h-12)
                  </label>
                  <Input
                    id="showcase-input"
                    defaultValue="Azeite Extra Virgem 500ml"
                    placeholder="Adicionar item rápido..."
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alinhamento Numérico (tabular-nums)</CardTitle>
                <CardDescription>
                  Todas as unidades (un, kg, g, L, ml, pct) e contadores usam
                  algarismos tabulares sem deslocamento horizontal.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 rounded-xl bg-surface-elevated p-4">
                {[
                  { item: "Ovos Caipiras", qty: "2 pct" },
                  { item: "Peito de Frango", qty: "1.5 kg" },
                  { item: "Queijo Parmesão", qty: "250 g" },
                  { item: "Leite Integral", qty: "3 L" },
                  { item: "Creme de Leite Fresco", qty: "500 ml" },
                  { item: "Abacate Manteiga", qty: "4 un" },
                ].map((row) => (
                  <div
                    key={row.item}
                    className="flex min-h-11 items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-1.5"
                  >
                    <span className="font-sans text-base font-semibold text-foreground">
                      {row.item}
                    </span>
                    <span className="rounded-lg bg-primary/12 px-2.5 py-0.5 font-sans text-sm font-bold text-primary tabular-nums">
                      {row.qty}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Seção 3 — As 8 Micro-interações */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-2xl font-bold text-foreground">
              3. As 8 Micro-interações Reutilizáveis
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Construídas em <code>src/components/motion/</code> com{" "}
            <code>motion/react</code>, respeitando{" "}
            <code>prefers-reduced-motion</code> e área mínima de toque de{" "}
            <code>48x48px</code>.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {/* #1 Crossfade icon com blur */}
            <Card>
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #1 · Crossfade icon com blur (150ms)
                </span>
                <CardTitle>AnimatedIconSwap</CardTitle>
                <CardDescription>
                  Transição suave entre ícones de estado com{" "}
                  <code>AnimatePresence</code> e <code>blur(4px)</code>.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-3 rounded-xl bg-surface-elevated p-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Código da família
                  </p>
                  <p className="font-sans text-lg font-bold tracking-widest text-primary tabular-nums">
                    CASA2026
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={triggerInviteCopy}
                  className="min-h-12 gap-2"
                >
                  <AnimatedIconSwap stateKey={inviteCopied ? "check" : "copy"}>
                    {inviteCopied ? (
                      <Check className="h-4 w-4 text-primary" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </AnimatedIconSwap>
                  {inviteCopied ? "Copiado!" : "Copiar convite"}
                </Button>
              </CardContent>
            </Card>

            {/* #2 Toggle squash */}
            <Card>
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #2 · Toggle squash (whileTap scale 0.92)
                </span>
                <CardTitle>ToggleSquashButton</CardTitle>
                <CardDescription>
                  Compressão elástica tátil (<code>stiffness: 500</code>,{" "}
                  <code>damping: 25</code>) para botões rápidos.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-elevated p-4">
                <ToggleSquashButton
                  active={squashActive}
                  onClick={() => {
                    setSquashActive((v) => !v);
                    setTapCount((c) => c + 1);
                  }}
                >
                  <Layers className="h-4 w-4" />
                  {squashActive ? "Agrupado" : "Alternar modo"}
                </ToggleSquashButton>

                <ToggleSquashButton onClick={() => setTapCount((c) => c + 1)}>
                  Toques:{" "}
                  <span className="font-bold text-primary tabular-nums">
                    {tapCount}
                  </span>
                </ToggleSquashButton>
              </CardContent>
            </Card>

            {/* #3 Segurar para confirmar */}
            <Card>
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #3 · Segurar para confirmar (700ms + vibração)
                </span>
                <CardTitle>HoldToConfirmButton</CardTitle>
                <CardDescription>
                  Preenchimento progressivo em Caqui (#D95829) que substitui
                  modais bloqueantes e previne toques curtos acidentais.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex min-h-20 items-center justify-between gap-3 rounded-xl bg-surface-elevated p-4">
                {holdDeleted ? (
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-muted-foreground">
                      Item excluído com segurança!
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setHoldDeleted(false)}
                      className="min-h-12 gap-1.5"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Restaurar
                    </Button>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="font-sans text-base font-semibold text-foreground">
                        Refrigerante 2L
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Toque curto avisa; segure p/ excluir
                      </p>
                    </div>
                    <HoldToConfirmButton
                      label="Segure p/ excluir"
                      ariaLabel="Segure para excluir item de demonstração"
                      onConfirm={() => setHoldDeleted(true)}
                    />
                  </>
                )}
              </CardContent>
            </Card>

            {/* #5 Tap pill glide */}
            <Card>
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #5 · Tap pill glide (layoutId)
                </span>
                <CardTitle>SegmentedPillTabs</CardTitle>
                <CardDescription>
                  Pílula deslizante em Ciano (#0D6073) para status de carrinhos
                  e alternância de ordenação.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 rounded-xl bg-surface-elevated p-4">
                <SegmentedPillTabs
                  layoutId="showcase-status-pill"
                  value={statusTab}
                  onChange={setStatusTab}
                  className="w-full"
                  options={[
                    { value: "em_andamento", label: "Em Andamento", count: 1 },
                    { value: "ativa", label: "Ativas", count: 3 },
                    { value: "concluida", label: "Concluídas", count: 8 },
                  ]}
                />

                <SegmentedPillTabs
                  layoutId="showcase-sort-pill"
                  value={sortTab}
                  onChange={setSortTab}
                  className="w-full"
                  options={[
                    {
                      value: "corredor",
                      label: "Por Corredor",
                      icon: <LayoutGrid className="h-4 w-4" />,
                    },
                    {
                      value: "insercao",
                      label: "Inserção",
                      icon: <ListOrdered className="h-4 w-4" />,
                    },
                  ]}
                />
              </CardContent>
            </Card>
          </div>

          {/* #4 Pulse de confirmar + No Carrinho (Largura total) */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #4 · Pulse de confirmar + Seção &ldquo;No Carrinho&rdquo;
                </span>
                <CardTitle>ConfirmPulseCheckbox &amp; ShoppingItemRow</CardTitle>
                <CardDescription>
                  Marque um item para ver o pulso em Ciano (#0D6073) e a
                  transferência imediata para a superfície Bege (#D9CAB0) &ldquo;No
                  Carrinho&rdquo;.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-border/80 bg-surface-elevated px-2.5 py-1">
                  <ConfirmPulseCheckbox
                    checked={standaloneChecked}
                    onCheckedChange={setStandaloneChecked}
                    ariaLabel="Testar checkbox isolado"
                  />
                  <span className="pr-2 text-xs font-semibold text-foreground">
                    Teste isolado
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDemoItems(INITIAL_DEMO_ITEMS)}
                >
                  Resetar lista
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                {pendingDemoItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-surface-elevated p-4 text-center text-sm font-semibold text-primary">
                    Todos os itens foram marcados como comprados!
                  </p>
                ) : (
                  pendingDemoItems.map((item) => (
                    <ShoppingItemRow
                      key={item.id}
                      item={item}
                      showCategoryBadge
                      canCheckInMarket
                      showEditControls
                      editInMarket={false}
                      onToggleCheck={(next) => toggleDemoItem(item.id, next)}
                      onEdit={() => {}}
                      onDelete={() => removeDemoItem(item.id)}
                    />
                  ))
                )}
              </div>

              {checkedDemoItems.length > 0 && (
                <section className="rounded-2xl border border-border/80 bg-background/55 p-3">
                  <button
                    type="button"
                    onClick={() => setCartExpanded((v) => !v)}
                    className="flex min-h-12 w-full items-center justify-between px-1 text-left"
                  >
                    <span className="flex items-center gap-2 font-sans text-sm font-bold text-foreground">
                      <ShoppingCart className="h-4 w-4 text-primary" />
                      No Carrinho
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary tabular-nums">
                        {checkedDemoItems.length}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                      {cartExpanded ? (
                        <>
                          Recolher <ChevronDown className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          Mostrar <ChevronRight className="h-4 w-4" />
                        </>
                      )}
                    </span>
                  </button>

                  {cartExpanded && (
                    <div className="mt-2 space-y-2">
                      {checkedDemoItems.map((item) => (
                        <ShoppingItemRow
                          key={item.id}
                          item={item}
                          showCategoryBadge
                          canCheckInMarket
                          showEditControls={false}
                          editInMarket={false}
                          onToggleCheck={(next) =>
                            toggleDemoItem(item.id, next)
                          }
                          onEdit={() => {}}
                          onDelete={() => {}}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            {/* #6 Skeleton handoff */}
            <Card className="md:col-span-1">
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #6 · Skeleton handoff
                </span>
                <CardTitle>SkeletonHandoff</CardTitle>
                <CardDescription>
                  Esqueleto em Bege (#D9CAB0) com crossfade suave sem salto de
                  layout.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={triggerSkeletonReplay}
                  disabled={simulatingLoad}
                  className="w-full gap-2"
                >
                  <RefreshCw className="h-4 w-4" />
                  {simulatingLoad
                    ? "Carregando..."
                    : "Simular carregamento (1.2s)"}
                </Button>

                <SkeletonHandoff
                  isLoading={simulatingLoad}
                  skeletonRows={2}
                  skeletonRowClassName="min-h-14"
                >
                  <div className="space-y-2">
                    <div className="flex min-h-14 items-center justify-between rounded-2xl border border-border/80 bg-surface-elevated px-3.5 py-2">
                      <span className="font-semibold text-foreground">
                        Pão Francês
                      </span>
                      <span className="font-bold text-primary tabular-nums">
                        8 un
                      </span>
                    </div>
                    <div className="flex min-h-14 items-center justify-between rounded-2xl border border-border/80 bg-surface-elevated px-3.5 py-2">
                      <span className="font-semibold text-foreground">
                        Manteiga c/ Sal
                      </span>
                      <span className="font-bold text-primary tabular-nums">
                        200 g
                      </span>
                    </div>
                  </div>
                </SkeletonHandoff>
              </CardContent>
            </Card>

            {/* #7 Rubber band past the edge */}
            <Card className="md:col-span-1">
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #7 · Rubber band past the edge
                </span>
                <CardTitle>RubberBandRail</CardTitle>
                <CardDescription>
                  Arraste horizontalmente além das bordas para sentir a
                  resistência elástica (<code>dragElastic=0.2</code>).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 rounded-xl bg-surface-elevated p-3.5">
                <RubberBandRail ariaLabel="Filtro elástico de corredores">
                  {CORRIDORS.map((corridor) => {
                    const active = selectedCorridor === corridor;
                    return (
                      <ToggleSquashButton
                        key={corridor}
                        active={active}
                        onClick={() => setSelectedCorridor(corridor)}
                        className="shrink-0 rounded-full px-4"
                      >
                        {corridor}
                      </ToggleSquashButton>
                    );
                  })}
                </RubberBandRail>
                <p className="text-xs text-muted-foreground">
                  Corredor selecionado:{" "}
                  <strong className="text-primary">{selectedCorridor}</strong>
                </p>
              </CardContent>
            </Card>

            {/* #8 Stage the focus */}
            <Card className="md:col-span-1">
              <CardHeader>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  #8 · Stage the focus
                </span>
                <CardTitle>StageFocusShell &amp; Dialog</CardTitle>
                <CardDescription>
                  Backdrop quente <code>{STAGE_BACKDROP_COLOR}</code> +{" "}
                  <code>backdrop-blur-xs</code> + recuo{" "}
                  <code>scale(0.97)</code>.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 rounded-xl bg-surface-elevated p-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ao abrir qualquer modal ou drawer do Markart, o plano de fundo
                  recua sutilmente para destacar a decisão atual.
                </p>
                <Button
                  type="button"
                  variant="cta"
                  onClick={() => setStageModalOpen(true)}
                  className="w-full"
                >
                  Testar Stage Focus
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      <Dialog open={stageModalOpen} onOpenChange={setStageModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Stage the Focus em ação</DialogTitle>
            <DialogDescription>
              Repare no backdrop escuro quente derivado do Verde Cacto com
              desfoque sutil e no recuo <code>scale(0.97)</code> da tela ao
              fundo.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border/80 bg-card/55 p-3.5 text-sm text-foreground">
            Superfície elevada (<code>#FFFFFF</code>) sobre cards em Bege (
            <code>#D9CAB0</code>) garante hierarquia imediata para concluir a
            compra ou detalhar um item.
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="default"
              onClick={() => setStageModalOpen(false)}
            >
              Perfeito, fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
