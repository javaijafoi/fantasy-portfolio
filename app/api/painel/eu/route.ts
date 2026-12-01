import { NextRequest, NextResponse } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/analytics";
import { getPainelSecret, isPainelAuthenticated } from "@/lib/painel-auth";
import { cleanText, cleanVid, fingerprint } from "@/lib/visitante";

// Marca este navegador como sendo do dono do painel (só com a senha já validada).
export async function POST(req: NextRequest) {
  if (!(await isPainelAuthenticated())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const vid = cleanVid(body.v);
  const fp = fingerprint(req, {
    tela: cleanText(body.t, 30),
    idioma: cleanText(body.l, 20),
    fuso: cleanText(body.z, 60),
  });
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/javai_marcar_dono`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_chave: getPainelSecret(), p_vid: vid, p_fp: fp }),
      cache: "no-store",
    });
    return NextResponse.json({ ok: res.ok }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
