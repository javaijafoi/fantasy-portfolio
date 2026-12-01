"use client";

import React from "react";
import { VisitorSummary } from "@/lib/analytics";

const TIPO_ROTULO: Record<string, string> = {
  ia: "IA",
  busca: "Busca",
  robo: "Robô",
};

function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function card(label: string, valor: React.ReactNode, sub?: string, cor = "text-white") {
  return (
    <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4">
      <span className="text-xs font-mono-code text-slate-400 block">{label}</span>
      <span className={`text-2xl sm:text-3xl font-bold mt-1 block ${cor}`}>{valor}</span>
      {sub && <span className="text-[11px] font-mono-code text-slate-400 mt-1 block">{sub}</span>}
    </div>
  );
}

export default function VisitantesPanel({ v, dias }: { v: VisitorSummary; dias: number }) {
  const tipo = (t: string) => v.tipos.find((x) => x.tipo === t);
  const humanos = tipo("humano");
  const dono = tipo("dono");
  const robos = v.tipos.filter((x) => ["ia", "busca", "robo"].includes(x.tipo));
  const robosVisitas = robos.reduce((a, b) => a + Number(b.visitas), 0);
  const ia = tipo("ia");
  const maxDia = Math.max(1, ...v.por_dia.map((d) => d.humanos));

  return (
    <>
      <section aria-label="Visitantes únicos" className="space-y-3">
        <h2 className="text-sm font-mono-code font-bold text-yellow-300">
          Pessoas de verdade ({dias}d)
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {card(
            "PESSOAS ÚNICAS",
            humanos?.visitantes ?? 0,
            `${humanos?.visitas ?? 0} visitas · ${
              humanos?.visitantes ? (Number(humanos.visitas) / humanos.visitantes).toFixed(1) : "0"
            } por pessoa`,
            "text-yellow-300"
          )}
          {card("VOLTARAM", v.humanos.recorrentes, "vieram em 2+ dias", "text-cyan-300")}
          {card("NOVAS", v.humanos.novos, `de ${v.humanos.total} já vistas`, "text-pink-400")}
          {card(
            "SÓ VOCÊ",
            dono?.visitas ?? 0,
            "seus acessos, fora da conta",
            "text-slate-200"
          )}
        </div>

        <div className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 space-y-2">
          <span className="text-xs font-mono-code text-slate-400">Pessoas únicas por dia</span>
          <div className="h-20 flex items-end gap-1 border-b border-white/10">
            {v.por_dia.map((d) => (
              <div
                key={d.dia}
                title={`${d.dia}: ${d.humanos} pessoas, ${d.visitas} visitas`}
                className="flex-1 bg-cyan-400/70 rounded-t"
                style={{ height: `${Math.max(d.humanos ? 6 : 1, (d.humanos / maxDia) * 100)}%` }}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-mono-code font-bold text-white">Quem mais acessa</h2>
          <p className="text-xs text-slate-400">
            Apelidos inventados. A mesma pessoa é reconhecida pelo navegador e, sem ele, por
            aparelho, idioma, tela e fuso. Nenhum endereço é guardado.
          </p>
        </div>
        {v.top.length === 0 ? (
          <p className="text-xs text-slate-500">Ainda sem visitantes identificados.</p>
        ) : (
          <ol className="space-y-2">
            {v.top.map((p, i) => (
              <li
                key={p.id}
                className="rounded-xl border border-white/10 bg-[#090612]/80 px-3 py-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-white">
                    <span className="text-pink-400 font-mono-code mr-2">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {p.apelido}
                    {p.aparelhos > 1 && (
                      <span className="ml-2 text-[11px] text-cyan-300 font-mono-code">
                        {p.aparelhos} aparelhos
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-mono-code text-cyan-300 font-bold shrink-0">
                    {p.visitas} visitas · {p.dias_ativos}d
                  </span>
                </div>
                <div className="text-[11px] font-mono-code text-slate-400">
                  {[p.nav, p.tela, p.idioma, p.pais].filter(Boolean).join(" · ")}
                  {" · "}visto por último {quando(p.ultimo)}
                </div>
                {p.apps && p.apps.length > 0 && (
                  <div className="text-[11px] font-mono-code text-slate-500">
                    Curte: {p.apps.map((a) => `${a.app} (${a.n})`).join(", ")}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-2xl border border-white/15 bg-[#120d24]/90 p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-mono-code font-bold text-white">
            Robôs e IAs ({robosVisitas} passagens, {ia?.visitas ?? 0} de IA)
          </h2>
          <p className="text-xs text-slate-400">
            Contados à parte e fora do ranking da fita. Aparecem só os que passam pela página
            inicial e pelos arquivos de leitura (llms.txt, mapa do site).
          </p>
        </div>
        {v.robos.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum robô visto no período.</p>
        ) : (
          <ul className="space-y-1.5">
            {v.robos.map((r) => (
              <li
                key={r.bot}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#090612]/80 px-3 py-2 text-xs"
              >
                <span className="text-white font-semibold">
                  <span className="mr-2 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono-code text-yellow-200">
                    {TIPO_ROTULO[r.tipo] ?? r.tipo}
                  </span>
                  {r.bot}
                </span>
                <span className="font-mono-code text-slate-400">
                  {r.visitas}x · {quando(r.ultimo)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
