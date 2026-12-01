import type { NextFetchEvent, NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { classifyUserAgent } from "@/lib/analytics";
import { registrarVisita } from "@/lib/visitante";

// Robôs (de IA, de busca e outros) não rodam JavaScript: anotamos aqui as passagens
// deles pela página inicial e pelos arquivos que eles leem.
export function proxy(req: NextRequest, event: NextFetchEvent) {
  const { tipo } = classifyUserAgent(req.headers.get("user-agent") || "");
  if (tipo !== "humano") {
    event.waitUntil(registrarVisita(req, "portfolio", "direto", {}));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/llms.txt", "/llms-full.txt", "/robots.txt", "/sitemap.xml"],
};
