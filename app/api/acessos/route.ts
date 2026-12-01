import { NextRequest, NextResponse } from "next/server";
import {
  AccessOrderResponse,
  AccessOrigin,
  AccessSummaryResponse,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  VisitorSummary,
  normalizeAppId,
} from "@/lib/analytics";
import { cleanText, cleanVid, registrarVisita } from "@/lib/visitante";
import { getPainelSecret, isPainelAuthenticated } from "@/lib/painel-auth";

const ALLOWED_SUBDOMAIN_RE = /^https:\/\/[a-z0-9-]+\.javaijafoi\.dev$/i;
const LOCALHOST_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  return (
    origin === "https://javaijafoi.dev" ||
    ALLOWED_SUBDOMAIN_RE.test(origin) ||
    LOCALHOST_RE.test(origin)
  );
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!isAllowedOrigin(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    "Content-Type": "application/json",
  };
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(origin),
  });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  let body: Record<string, unknown> = {};
  try {
    const raw = await req.text();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        body = parsed as Record<string, unknown>;
      }
    }
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400, headers });
  }

  const app = normalizeAppId(body.app);
  if (!app) {
    return NextResponse.json({ ok: false, error: "app inválido" }, { status: 400, headers });
  }

  const origem: AccessOrigin = body.origem === "portfolio" ? "portfolio" : "direto";

  const ok = await registrarVisita(req, app, origem, {
    vid: cleanVid(body.v),
    tela: cleanText(body.t, 30),
    idioma: cleanText(body.l, 20),
    fuso: cleanText(body.z, 60),
  });
  if (!ok) {
    return NextResponse.json({ ok: false, configured: false }, { status: 202, headers });
  }
  return NextResponse.json({ ok: true }, { status: 200, headers });
}

export async function GET(req: NextRequest) {
  const rawDias = Number(req.nextUrl.searchParams.get("dias") || "30");
  const dias = Number.isFinite(rawDias)
    ? Math.max(1, Math.min(365, Math.round(rawDias)))
    : 30;
  const detalhes = req.nextUrl.searchParams.get("detalhes") === "1";

  // Modo privado: estatísticas e números detalhados exigem autenticação do painel.
  if (detalhes) {
    const authenticated = await isPainelAuthenticated();
    if (!authenticated) {
      return NextResponse.json(
        { error: "Não autorizado" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/javai_resumo_acessos`, {
        method: "POST",
        headers: supabaseHeaders(),
        body: JSON.stringify({ p_dias: dias, p_chave: getPainelSecret() }),
        cache: "no-store",
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        const authMismatch =
          errBody.includes("nao_autorizado") || errBody.includes("42501");
        const empty: AccessSummaryResponse = {
          configured: false,
          authMismatch,
          dias,
          por_app: [],
          por_dia: [],
          updatedAt: new Date().toISOString(),
        };
        return NextResponse.json(empty, {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        });
      }

      const data = await res.json();
      let visitantes: VisitorSummary | null = null;
      try {
        const rv = await fetch(`${SUPABASE_URL}/rest/v1/rpc/javai_resumo_visitantes`, {
          method: "POST",
          headers: supabaseHeaders(),
          body: JSON.stringify({ p_dias: dias, p_chave: getPainelSecret() }),
          cache: "no-store",
          signal: controller.signal,
        });
        if (rv.ok) visitantes = (await rv.json()) as VisitorSummary;
      } catch {
        visitantes = null;
      }
      const payload: AccessSummaryResponse = {
        configured: true,
        visitantes,
        hoje: typeof data?.hoje === "string" ? data.hoje : undefined,
        dias: typeof data?.dias === "number" ? data.dias : dias,
        por_app: Array.isArray(data?.por_app) ? data.por_app : [],
        por_dia: Array.isArray(data?.por_dia) ? data.por_dia : [],
        updatedAt: new Date().toISOString(),
      };

      return NextResponse.json(payload, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      const empty: AccessSummaryResponse = {
        configured: false,
        dias,
        por_app: [],
        por_dia: [],
        updatedAt: new Date().toISOString(),
      };
      return NextResponse.json(empty, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    } finally {
      clearTimeout(timer);
    }
  }

  // Modo público (para a fita): retorna somente a ordem dos IDs, sem expor números.
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/javai_ordem_acessos`, {
      method: "POST",
      headers: supabaseHeaders(),
      body: JSON.stringify({ p_dias: dias }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) {
      const empty: AccessOrderResponse = {
        configured: false,
        ordem: [],
        updatedAt: new Date().toISOString(),
      };
      return NextResponse.json(empty, {
        status: 200,
        headers: { ...headers, "Cache-Control": "no-store" },
      });
    }

    const data = await res.json();
    const ordem = Array.isArray(data)
      ? data.filter((x): x is string => typeof x === "string")
      : [];
    const payload: AccessOrderResponse = {
      configured: true,
      ordem,
      updatedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        ...headers,
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch {
    const empty: AccessOrderResponse = {
      configured: false,
      ordem: [],
      updatedAt: new Date().toISOString(),
    };
    return NextResponse.json(empty, {
      status: 200,
      headers: { ...headers, "Cache-Control": "no-store" },
    });
  } finally {
    clearTimeout(timer);
  }
}
