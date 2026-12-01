// Identificador anônimo do navegador, compartilhado entre os subdomínios de javaijafoi.dev.
export function getVisitorId(): string {
  try {
    const m = document.cookie.match(/(?:^|; )jv=([a-z0-9]{12,40})/);
    let id = m ? m[1] : "";
    if (!id) {
      try { id = localStorage.getItem("javai.vid") || ""; } catch { id = ""; }
    }
    if (!/^[a-z0-9]{12,40}$/.test(id)) {
      const a = new Uint8Array(12);
      crypto.getRandomValues(a);
      id = Array.from(a, (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
    }
    const dom = location.hostname.endsWith("javaijafoi.dev") ? "; domain=.javaijafoi.dev" : "";
    document.cookie = "jv=" + id + "; max-age=63072000; path=/; samesite=lax" + dom;
    try { localStorage.setItem("javai.vid", id); } catch {}
    return id;
  } catch {
    return "";
  }
}

export function visitorHints() {
  let fuso = "";
  try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  return {
    v: getVisitorId(),
    t: `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`,
    l: navigator.language || "",
    z: fuso,
  };
}
