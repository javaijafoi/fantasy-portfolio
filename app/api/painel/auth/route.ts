import { NextRequest, NextResponse } from "next/server";
import {
  PAINEL_COOKIE_NAME,
  getPainelSecret,
  isPainelAuthenticated,
  safeEqualText,
  signPainelToken,
} from "@/lib/painel-auth";

export async function GET() {
  const secret = getPainelSecret();
  const authenticated = await isPainelAuthenticated();

  return NextResponse.json(
    { configured: Boolean(secret), locked: true, authenticated },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const secret = getPainelSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PAINEL_SENHA não configurada na Vercel." },
      { status: 503 }
    );
  }

  let senha = "";
  try {
    const body = await req.json();
    if (body && typeof body.senha === "string") {
      senha = body.senha;
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Requisição inválida" }, { status: 400 });
  }

  if (!safeEqualText(senha, secret)) {
    return NextResponse.json({ ok: false, error: "Senha incorreta" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true, configured: true, locked: true, authenticated: true });
  res.cookies.set(PAINEL_COOKIE_NAME, signPainelToken(secret), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PAINEL_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
