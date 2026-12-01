import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const PAINEL_COOKIE_NAME = "javai_painel";
const COOKIE_PAYLOAD = "javai-painel-ok";

export function getPainelSecret(): string {
  return (process.env.PAINEL_SENHA || "").trim();
}

export function signPainelToken(secret: string): string {
  return createHmac("sha256", secret).update(COOKIE_PAYLOAD).digest("hex");
}

export function safeEqualText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function isPainelAuthenticated(): Promise<boolean> {
  const secret = getPainelSecret();
  if (!secret) return false;

  const store = await cookies();
  const token = store.get(PAINEL_COOKIE_NAME)?.value || "";
  return Boolean(token) && safeEqualText(token, signPainelToken(secret));
}
