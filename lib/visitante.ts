import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  VisitorKind,
  classifyUserAgent,
  summarizeBrowser,
} from "@/lib/analytics";

type HeaderSource = Pick<NextRequest, "headers">;

export interface VisitHints {
  vid?: string | null;
  tela?: string | null;
  idioma?: string | null;
  fuso?: string | null;
}

export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t || null;
}

export function cleanVid(v: unknown): string | null {
  return typeof v === "string" && /^[a-z0-9]{12,40}$/.test(v) ? v : null;
}

function clientIp(req: HeaderSource): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (
    req.headers.get("x-real-ip") ||
    (fwd ? fwd.split(",")[0].trim() : "") ||
    "0.0.0.0"
  );
}

// Só o hash sai daqui: o endereço nunca é gravado nem enviado ao banco.
export function fingerprint(req: HeaderSource, hints: VisitHints): string {
  const secret = process.env.PAINEL_SENHA || "javai-visitante";
  const partes = [
    clientIp(req),
    req.headers.get("user-agent") || "",
    hints.idioma || "",
    hints.fuso || "",
    hints.tela || "",
  ].join("|");
  return createHmac("sha256", secret).update(partes).digest("hex").slice(0, 32);
}

export async function registrarVisita(
  req: HeaderSource,
  app: string,
  origem: "portfolio" | "direto",
  hints: VisitHints
): Promise<boolean> {
  const ua = req.headers.get("user-agent") || "";
  const { tipo, bot } = classifyUserAgent(ua);
  const humano = tipo === "humano";
  const body = {
    p_app: app,
    p_origem: origem,
    p_vid: humano ? cleanVid(hints.vid) : null,
    p_fp: humano ? fingerprint(req, hints) : null,
    p_tipo: tipo as VisitorKind,
    p_bot: bot,
    p_idioma: humano ? cleanText(hints.idioma, 20) : null,
    p_fuso: humano ? cleanText(hints.fuso, 60) : null,
    p_tela: humano ? cleanText(hints.tela, 30) : null,
    p_nav: humano ? summarizeBrowser(ua) : null,
    p_pais: humano ? cleanText(req.headers.get("x-vercel-ip-country"), 2) : null,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/javai_registrar_visita`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
