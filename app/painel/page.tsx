import type { Metadata } from "next";
import PainelClient from "@/components/PainelClient";

export const metadata: Metadata = {
  title: "Painel de Acessos",
  description: "Painel simplificado de acessos dos projetos de javaijafoi.dev.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function PainelPage() {
  return <PainelClient />;
}
