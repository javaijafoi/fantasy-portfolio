import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "javai_painel";
const COOKIE_PAYLOAD = "javai-painel-ok";

function getSecret(): string {
  return (process.env.PAINEL_SENHA || "").trim();
}

function signToken(secret: string): string {
  return createHmac("sha256", secret).update(COOKIE_PAYLOAD).digest("hex");
}

function safeEqualText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function GET() {
  const secret = getSecret();
  if (!secret) {
    return NextResponse.json(
      { locked: false, authenticated: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value || "";
  const authenticated = Boolean(token) && safeEqualText(token, signToken(secret));

  return NextResponse.json(
    { locked: true, authenticated },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const secret = getSecret();
  if (!secret) {
    return NextResponse.json({ ok: true, locked: false, authenticated: true });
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

  const res = NextResponse.json({ ok: true, locked: true, authenticated: true });
  res.cookies.set(COOKIE_NAME, signToken(secret), {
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
  res.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
