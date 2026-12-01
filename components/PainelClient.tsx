"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CALIFORNIA_PROJECTS, ProjectCard, TapeSide, TAPE_SIDES } from "@/data/projects";
import { EXTRA_PROJECTS } from "@/lib/site";
import VisitantesPanel from "@/components/VisitantesPanel";
import { visitorHints } from "@/lib/visitor-client";
import {
  AccessSummaryResponse,
  AppAccessRow,
  SETUP_SQL,
  normalizeAppId,
} from "@/lib/analytics";
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Lock,
  LogOut,
  RefreshCw,
} from "lucide-react";

interface AuthState {
  loading: boolean;
  configured: boolean;
  authenticated: boolean;
}

const PERIOD_OPTIONS = [7, 30, 90] as const;

function formatDiaCurto(isoDia: string): string {
  const parts = isoDia.split("-");
  if (parts.length !== 3) return isoDia;
  return `${parts[2]}/${parts[1]}`;
}

export default function PainelClient() {
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    configured: false,
    authenticated: false,
  });
  const [senha, setSenha] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [dias, setDias] = useState<number>(30);
  const [data, setData] = useState<AccessSummaryResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const checkAuth = useCallback(async () => {
    try {
      const r = await fetch("/api/painel/auth", { cache: "no-store" });
      if (!r.ok) throw new Error("auth");
      const j = await r.json();
      setAuth({
        loading: false,
        configured: Boolean(j.configured),
        authenticated: Boolean(j.authenticated),
      });
    } catch {
      setAuth({ loading: false, configured: false, authenticated: false });
    }
  }, []);

  const loadData = useCallback(async (periodDias: number) => {
    setRefreshing(true);
    try {
      const r = await fetch(`/api/acessos?detalhes=1&dias=${periodDias}&fresh=1`, {
        cache: "no-store",
      });
      if (r.status === 401) {
        setData(null);
        setAuth((prev) => ({ ...prev, loading: false, authenticated: false }));
        return;
      }
      if (r.ok) {
        const j: AccessSummaryResponse = await r.json();
        setData(j);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/painel/auth", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("auth"))))
      .then((j) => {
        if (!active) return;
        setAuth({
          loading: false,
          configured: Boolean(j.configured),
          authenticated: Boolean(j.authenticated),
        });
      })
      .catch(() => {
        if (!active) return;
        setAuth({ loading: false, configured: false, authenticated: false });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (auth.loading || !auth.authenticated) return;
    let active = true;
    fetch(`/api/acessos?detalhes=1&dias=${dias}&fresh=1`, { cache: "no-store" })
      .then((r) => {
        if (r.status === 401) {
          if (active) {
            setData(null);
            setAuth((prev) => ({ ...prev, loading: false, authenticated: false }));
          }
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((j: AccessSummaryResponse | null) => {
        if (active && j) setData(j);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth.authenticated, auth.loading, dias]);

  // Marca este navegador como sendo do dono, para separar os acessos dele dos de visitantes.
  useEffect(() => {
    if (auth.loading || !auth.authenticated) return;
    fetch("/api/painel/eu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(visitorHints()),
    }).catch(() => {});
  }, [auth.authenticated, auth.loading]);

  const loadingData =
    refreshing || (!auth.loading && auth.authenticated && (!data || data.dias !== dias));

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);
    try {
      const r = await fetch("/api/painel/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      if (!r.ok) {
        setAuthError("Senha incorreta.");
        return;
      }
      setSenha("");
      await checkAuth();
    } catch {
      setAuthError("Erro ao verificar senha.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/painel/auth", { method: "DELETE" });
    setData(null);
    await checkAuth();
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SETUP_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // clipboard indisponível
    }
  };

  const byApp = useMemo(() => {
    const map = new Map<string, AppAccessRow>();
    for (const row of data?.por_app || []) {
      map.set(row.app, row);
    }
    return map;
  }, [data]);

  const kpis = useMemo(() => {
    const rows = data?.por_app || [];
    let hoje = 0;
    let dias7 = 0;
    let periodo = 0;
    let viaPortfolio = 0;
    let viaDireto = 0;
    let total = 0;

    for (const r of rows) {
      hoje += Number(r.hoje) || 0;
      dias7 += Number(r.dias_7) || 0;
      periodo += Number(r.periodo) || 0;
      viaPortfolio += Number(r.via_portfolio) || 0;
      viaDireto += Number(r.via_direto) || 0;
      total += Number(r.total) || 0;
    }

    return { hoje, dias7, periodo, viaPortfolio, viaDireto, total };
  }, [data]);

  const rankedBySide = useMemo(() => {
    const rank = (side: TapeSide) => {
      const list = CALIFORNIA_PROJECTS.filter((p) => p.side === side);
      return [...list]
        .sort((a, b) => {
          const ra = byApp.get(a.id);
          const rb = byApp.get(b.id);
          const diff = (rb?.periodo ?? 0) - (ra?.periodo ?? 0);
          if (diff !== 0) return diff;
          return (rb?.total ?? 0) - (ra?.total ?? 0);
        })
        .map((proj) => ({
          proj,
          stats: byApp.get(proj.id),
        }));
    };

    return { A: rank("A"), B: rank("B") };
  }, [byApp]);

  const maxDayTotal = useMemo(() => {
    let max = 1;
    for (const d of data?.por_dia || []) {
      if (d.total > max) max = d.total;
    }
    return max;
  }, [data]);

  if (auth.loading) {
    return (
      <main className="min-h-dvh bg-[#090612] text-slate-100 flex items-center justify-center p-6 font-mono-code text-sm">
        Carregando painel...
      </main>
    );
  }

  // Fail-closed: sem PAINEL_SENHA definida na Vercel, nada é exibido.
  if (!auth.configured) {
    return (
      <main className="min-h-dvh bg-[#090612] text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-yellow-400/40 bg-[#120d24] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2.5 text-yellow-300 font-mono-code text-sm font-bold">
            <Lock className="w-4 h-4" />
            <span>PAINEL TRANCADO // CONFIGURAÇÃO INICIAL</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Os números de acesso ficam fechados por padrão. Para destrancar só para você:
          </p>
          <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
            <li>
              Crie a variável <code className="text-cyan-300">PAINEL_SENHA</code> em{" "}
              <strong>Vercel → fantasy-portfolio → Settings → Environment Variables</strong> e faça redeploy.
            </li>
            <li>
              Rode o SQL no <strong>Supabase SQL Editor</strong> trocando{" "}
              <code className="text-yellow-200">&apos;TROQUE-PELA-MESMA-SENHA-DA-VERCEL&apos;</code> pela mesma senha.
            </li>
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="px-3 py-2 rounded-lg bg-yellow-300 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSql ? "SQL copiado!" : "Copiar SQL"}</span>
              </button>
              <a
                href="https://supabase.com/dashboard/project/xhncsuemwfybihpxzvfj/sql/new"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg border border-white/20 text-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-white/10"
              >
                <span>Abrir SQL Editor</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              ← Voltar ao portfólio
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!auth.authenticated) {
    return (
      <main className="min-h-dvh bg-[#090612] text-slate-100 flex items-center justify-center p-6">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#120d24] p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-2.5 text-yellow-300 font-mono-code text-sm font-bold">
            <Lock className="w-4 h-4" />
            <span>PAINEL PRIVADO // JAVAI-OS</span>
          </div>
          <p className="text-xs text-slate-300">
            Digite sua senha do painel para ver os acessos.
          </p>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Senha do painel"
            autoFocus
            required
            className="w-full rounded-lg border border-white/20 bg-[#090612] px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
          />
          {authError && <p className="text-xs text-pink-400">{authError}</p>}
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              ← Voltar ao portfólio
            </Link>
            <button
              type="submit"
              disabled={authSubmitting}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-pink-500 to-purple-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {authSubmitting ? "Entrando..." : "Entrar"}
            </button>
          </div>
        </form>
      </main>
    );
  }

  const renderSideList = (
    side: TapeSide,
    items: { proj: ProjectCard; stats: AppAccessRow | undefined }[]
  ) => {
    const info = TAPE_SIDES[side];
    const maxHits = Math.max(1, ...items.map((i) => i.stats?.periodo ?? 0));

    return (
      <section className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-sm font-mono-code font-bold text-yellow-300">
              {info.name} · {info.label}
            </h2>
            <p className="text-xs text-slate-400">{info.blurb}</p>
          </div>
          <span className="text-xs font-mono-code px-2 py-0.5 rounded bg-white/5 border border-white/10 text-cyan-300">
            {items.length} faixas
          </span>
        </div>

        <ol className="space-y-2.5">
          {items.map(({ proj, stats }, idx) => {
            const periodoHits = stats?.periodo ?? 0;
            const hojeHits = stats?.hoje ?? 0;
            const totalHits = stats?.total ?? 0;
            const pct = periodoHits > 0 ? Math.max(4, Math.round((periodoHits / maxHits) * 100)) : 0;

            return (
              <li
                key={proj.id}
                className="rounded-xl border border-white/10 bg-[#090612]/80 px-3 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-mono-code font-bold text-pink-400 w-6 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-base shrink-0">{proj.icon}</span>
                    <a
                      href={proj.vercelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-white hover:text-cyan-300 truncate inline-flex items-center gap-1"
                    >
                      <span className="truncate">{proj.title}</span>
                      <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                    </a>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono-code shrink-0">
                    <span className="text-cyan-300 font-bold" title={`Acessos nos últimos ${dias} dias`}>
                      {periodoHits}
                    </span>
                    <span className="text-slate-400 hidden sm:inline" title="Hoje">
                      hoje {hojeHits}
                    </span>
                    <span className="text-slate-500 hidden md:inline" title="Total histórico">
                      tot {totalHits}
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      side === "A"
                        ? "bg-gradient-to-r from-cyan-400 to-yellow-300"
                        : "bg-gradient-to-r from-pink-500 to-purple-400"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  };

  const hubStats = byApp.get("portfolio");
  const extras = EXTRA_PROJECTS.map((ep) => ({
    ...ep,
    stats: byApp.get(normalizeAppId(ep.name) || ""),
  }));

  return (
    <main className="min-h-dvh bg-[#090612] text-slate-100 px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-cyan-300 font-mono-code text-xs">
              <BarChart3 className="w-4 h-4" />
              <span>JAVAI-OS // ANALYTICS PRIVADO</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              Painel de Acessos
            </h1>
            <p className="text-xs text-slate-400">
              Os projetos mais acessados sobem automaticamente dentro de cada lado da fita (Lado A e Lado B).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/15 bg-[#120d24] p-0.5">
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDias(p)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono-code cursor-pointer transition-colors ${
                    dias === p
                      ? "bg-pink-500 text-white font-bold"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {p}d
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => loadData(dias)}
              disabled={loadingData}
              className="px-3 py-2 rounded-lg border border-white/15 bg-[#120d24] hover:bg-white/10 text-xs font-mono-code flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span>Atualizar</span>
            </button>

            <Link
              href="/"
              className="px-3 py-2 rounded-lg border border-white/15 bg-[#120d24] hover:bg-white/10 text-xs font-mono-code flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Portfólio</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-lg border border-white/15 bg-[#120d24] hover:bg-white/10 text-xs font-mono-code text-pink-300 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </header>

        {/* Banner caso o SQL ainda não tenha sido aplicado ou a senha no Supabase esteja diferente */}
        {data && !data.configured && (
          <section className="rounded-2xl border border-yellow-400/50 bg-yellow-500/10 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-yellow-300">
                  {data.authMismatch
                    ? "Senha do Supabase diferente da PAINEL_SENHA na Vercel"
                    : "Falta só rodar o SQL uma vez no Supabase"}
                </h2>
                <p className="text-xs text-slate-200 mt-1">
                  {data.authMismatch ? (
                    <>
                      Copie o SQL, troque{" "}
                      <code>&apos;TROQUE-PELA-MESMA-SENHA-DA-VERCEL&apos;</code> pela mesma senha definida em{" "}
                      <code>PAINEL_SENHA</code> na Vercel e rode no SQL Editor de <code>xhncsuemwfybihpxzvfj</code>.
                    </>
                  ) : (
                    <>
                      Copie o SQL abaixo, troque{" "}
                      <code>&apos;TROQUE-PELA-MESMA-SENHA-DA-VERCEL&apos;</code> pela mesma senha de{" "}
                      <code>PAINEL_SENHA</code> e rode uma vez no SQL Editor do projeto{" "}
                      <code>xhncsuemwfybihpxzvfj</code>.
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="px-3 py-2 rounded-lg bg-yellow-300 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? "SQL copiado!" : "Copiar SQL"}</span>
                </button>
                <a
                  href="https://supabase.com/dashboard/project/xhncsuemwfybihpxzvfj/sql/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-yellow-300/50 text-yellow-200 text-xs font-bold flex items-center gap-1.5 hover:bg-yellow-300/10"
                >
                  <span>Abrir SQL Editor</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </section>
        )}

        {/* KPIs */}
        <section aria-label="Resumo de acessos" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4">
            <span className="text-xs font-mono-code text-slate-400 block">HOJE</span>
            <span className="text-2xl sm:text-3xl font-bold text-yellow-300 mt-1 block">
              {kpis.hoje}
            </span>
          </div>
          <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4">
            <span className="text-xs font-mono-code text-slate-400 block">ÚLTIMOS 7 DIAS</span>
            <span className="text-2xl sm:text-3xl font-bold text-cyan-300 mt-1 block">
              {kpis.dias7}
            </span>
          </div>
          <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4">
            <span className="text-xs font-mono-code text-slate-400 block">
              PERÍODO ({dias}D)
            </span>
            <span className="text-2xl sm:text-3xl font-bold text-pink-400 mt-1 block">
              {kpis.periodo}
            </span>
            <span className="text-[11px] font-mono-code text-slate-400 mt-1 block">
              Portfólio {kpis.viaPortfolio} · Direto {kpis.viaDireto}
            </span>
          </div>
          <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4">
            <span className="text-xs font-mono-code text-slate-400 block">TOTAL GERAL</span>
            <span className="text-2xl sm:text-3xl font-bold text-white mt-1 block">
              {kpis.total}
            </span>
          </div>
        </section>

        {/* Gráfico diário */}
        <section className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-mono-code font-bold text-white">
              Acessos por dia (últimos {dias} dias)
            </h2>
            <span className="text-xs font-mono-code text-slate-400">
              {data?.updatedAt
                ? `Atualizado ${new Date(data.updatedAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Carregando..."}
            </span>
          </div>

          <div className="h-32 flex items-end gap-1 pt-2 border-b border-white/10">
            {(data?.por_dia || []).map((d) => {
              const hPct = d.total > 0 ? Math.max(8, Math.round((d.total / maxDayTotal) * 100)) : 3;
              return (
                <div
                  key={d.dia}
                  title={`${formatDiaCurto(d.dia)}: ${d.total} acessos (portfólio ${d.portfolio}, direto ${d.direto})`}
                  className="flex-1 h-full flex items-end group"
                >
                  <div
                    className={`w-full rounded-t transition-all ${
                      d.total > 0
                        ? "bg-gradient-to-t from-pink-500 to-cyan-400 group-hover:brightness-125"
                        : "bg-white/10"
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                </div>
              );
            })}
            {(!data || data.por_dia.length === 0) && (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 font-mono-code">
                Sem dados diários ainda.
              </div>
            )}
          </div>

          {data && data.por_dia.length > 0 && (
            <div className="flex justify-between text-[11px] font-mono-code text-slate-500">
              <span>{formatDiaCurto(data.por_dia[0].dia)}</span>
              <span>{formatDiaCurto(data.por_dia[data.por_dia.length - 1].dia)}</span>
            </div>
          )}
        </section>

        {data?.visitantes && <VisitantesPanel v={data.visitantes} dias={dias} />}

        {/* Rankings Lado A e Lado B */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {renderSideList("A", rankedBySide.A)}
          {renderSideList("B", rankedBySide.B)}
        </div>

        {/* Hub & Extras */}
        <section className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-code text-slate-400">HUB &amp; EXTRAS:</span>
            <span className="px-2.5 py-1 rounded-lg bg-[#090612] border border-white/10">
              🌴 <strong>javaijafoi.dev</strong>{" "}
              <span className="text-cyan-300 font-mono-code ml-1">
                {hubStats?.periodo ?? 0} ({dias}d) · tot {hubStats?.total ?? 0}
              </span>
            </span>
            {extras.map((ep) => (
              <a
                key={ep.name}
                href={ep.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-[#090612] border border-white/10 hover:border-pink-400/50"
              >
                📼 <strong>{ep.name}</strong>{" "}
                <span className="text-cyan-300 font-mono-code ml-1">
                  {ep.stats?.periodo ?? 0} ({dias}d)
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Dica opcional de contagem direta */}
        <details className="rounded-2xl border border-white/10 bg-[#120d24]/60 p-4 text-xs text-slate-300">
          <summary className="cursor-pointer font-mono-code font-bold text-slate-200">
            Contagem direta nos subdomínios (opcional)
          </summary>
          <div className="mt-3 text-slate-400 leading-relaxed">
            Qualquer subdomínio que já carrega <code>feedback.js</code> passa a contar acessos diretos automaticamente;
            nos demais, basta incluir:{" "}
            <code>{`<script src="https://javaijafoi.dev/feedback.js" data-app="nome-do-app" defer></script>`}</code>
          </div>
        </details>
      </div>
    </main>
  );
}
