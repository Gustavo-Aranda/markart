import type { Metadata } from "next";
import { Fraunces, Nunito } from "next/font/google";

import { MotionProvider } from "@/components/motion/motion-provider";
import { StageFocusShell } from "@/components/motion/stage-focus";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Markart — Lista de Compras Familiar",
  description:
    "Gerencie carrinhos e listas de compras compartilhadas da família.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${fraunces.variable} ${nunito.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <MotionProvider>
          <QueryProvider>
            <AuthProvider>
              <StageFocusShell>{children}</StageFocusShell>
            </AuthProvider>
          </QueryProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
