import { CALIFORNIA_PROJECTS, ProjectCard, TapeSide } from "@/data/projects";
import { EXTRA_PROJECTS } from "@/lib/site";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://xhncsuemwfybihpxzvfj.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_MJ29j25WCA42QkQedXvJew_2yrxz-2I";

export type AccessOrigin = "portfolio" | "direto";

export interface AppAccessRow {
  app: string;
  total: number;
  periodo: number;
  dias_7: number;
  hoje: number;
  via_portfolio: number;
  via_direto: number;
}

export interface DailyAccessRow {
  dia: string;
  total: number;
  portfolio: number;
  direto: number;
}

export interface AccessSummaryResponse {
  configured: boolean;
  authMismatch?: boolean;
  hoje?: string;
  dias: number;
  por_app: AppAccessRow[];
  por_dia: DailyAccessRow[];
  visitantes?: VisitorSummary | null;
  updatedAt: string;
}

export interface AccessOrderResponse {
  configured: boolean;
  ordem: string[];
  updatedAt: string;
}

export const APP_ALIASES: Record<string, string> = {
  "pico-multitool": "pico-multitool",
  multitool: "pico-multitool",
  "pico-tools": "pico-multitool",
  picotools: "pico-multitool",
  rolador: "rolador",
  rede: "rede",
  "rede-git": "rede",
  "jogo-davi": "jogo-davi",
  jogodavi: "jogo-davi",
  "jogo-do-davi": "jogo-davi",
  "central-clt": "central-clt",
  clt: "central-clt",
  "racha-conta": "racha-conta",
  rachaconta: "racha-conta",
  "pico-quiz": "pico-quiz",
  quiz: "pico-quiz",
  "quiz-pico": "pico-quiz",
  "pico-qr": "pico-qr",
  qrcode: "pico-qr",
  qr: "pico-qr",
  matusalem: "matusalem",
  "poc-vampire": "matusalem",
  "pico-poetry": "pico-poetry",
  poesia: "pico-poetry",
  "arena-de-arton": "arena-de-arton",
  arena: "arena-de-arton",
  "pico-tafl": "pico-tafl",
  tafl: "pico-tafl",
  "pico-faunetes": "pico-faunetes",
  faunetes: "pico-faunetes",
  "pinta-kara": "pinta-kara",
  pintakara: "pinta-kara",
  "era-vargas": "era-vargas",
  equilibrista: "era-vargas",
  "era-vargas-seliga": "era-vargas",
  "picotron-arena": "picotron-arena",
  picotron: "picotron-arena",
  "picotron-arcade": "picotron-arena",
  antigravitus: "antigravitus",
  "ihunt-chronicle": "ihunt-chronicle",
  ihunt: "ihunt-chronicle",
  ifone: "ifone",
  "ihunt-app": "ihunt-app",
  portfolio: "portfolio",
  javaijafoi: "portfolio",
  "fantasy-portfolio": "portfolio",
  "javai-os": "portfolio",
};

export function normalizeAppId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!cleaned) return null;
  return APP_ALIASES[cleaned] ?? null;
}

function normalizeUrl(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, "");
}

export function findProjectIdByUrl(url: string): string | null {
  const target = normalizeUrl(url);
  for (const p of CALIFORNIA_PROJECTS) {
    if (normalizeUrl(p.vercelUrl) === target) return p.id;
    if (p.githubUrl && normalizeUrl(p.githubUrl) === target) return p.id;
  }
  for (const ep of EXTRA_PROJECTS) {
    if (normalizeUrl(ep.url) === target || normalizeUrl(ep.repo) === target) {
      return normalizeAppId(ep.name);
    }
  }
  return null;
}

export function sortProjectsByOrder(
  projects: ProjectCard[],
  ordem: string[]
): ProjectCard[] {
  if (!ordem.length) return projects;
  const rank = new Map(ordem.map((id, i) => [id, i]));
  const sortSide = (side: TapeSide) =>
    projects
      .filter((p) => p.side === side)
      .sort(
        (a, b) =>
          (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER)
      );

  return [...sortSide("A"), ...sortSide("B")];
}

const BOT_UA_RE =
  /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|preview|curl|wget|python|http-client|monitoring|gtmetrix|pagespeed/i;

export function isBotUserAgent(ua: string): boolean {
  if (!ua) return false;
  return BOT_UA_RE.test(ua);
}

export type VisitorKind = "humano" | "dono" | "ia" | "busca" | "robo";

// Robôs de IA: treinam ou respondem perguntas usando o conteúdo do site.
const AI_BOTS: Array<[RegExp, string]> = [
  [/GPTBot/i, "GPTBot (OpenAI)"],
  [/ChatGPT-User/i, "ChatGPT (usuário)"],
  [/OAI-SearchBot/i, "OAI-SearchBot (OpenAI)"],
  [/ClaudeBot|Claude-Web/i, "ClaudeBot (Anthropic)"],
  [/Claude-User/i, "Claude (usuário)"],
  [/Claude-SearchBot/i, "Claude-SearchBot"],
  [/anthropic-ai/i, "anthropic-ai"],
  [/PerplexityBot/i, "PerplexityBot"],
  [/Perplexity-User/i, "Perplexity (usuário)"],
  [/Google-Extended|GoogleOther|Google-CloudVertexBot/i, "Google (IA)"],
  [/CCBot/i, "CCBot (Common Crawl)"],
  [/Bytespider/i, "Bytespider (ByteDance)"],
  [/Amazonbot/i, "Amazonbot"],
  [/Applebot-Extended/i, "Applebot-Extended"],
  [/meta-externalagent|meta-externalfetcher|FacebookBot/i, "Meta (IA)"],
  [/MistralAI-User|mistral/i, "Mistral"],
  [/DuckAssistBot/i, "DuckAssist"],
  [/cohere-ai|cohere/i, "Cohere"],
  [/YouBot/i, "YouBot"],
  [/Diffbot/i, "Diffbot"],
  [/ImagesiftBot|Timpibot|PetalBot|omgili/i, "Coletor de IA"],
];

const SEARCH_BOTS: Array<[RegExp, string]> = [
  [/Googlebot|AdsBot-Google|Google-InspectionTool|Storebot-Google/i, "Googlebot"],
  [/bingbot|BingPreview|msnbot/i, "Bingbot"],
  [/DuckDuckBot/i, "DuckDuckBot"],
  [/YandexBot|Yandex/i, "YandexBot"],
  [/Baiduspider/i, "Baiduspider"],
  [/Applebot/i, "Applebot"],
  [/Slurp/i, "Yahoo Slurp"],
  [/SeznamBot|Sogou|Qwantify|Exabot/i, "Outro buscador"],
];

export function classifyUserAgent(ua: string): { tipo: VisitorKind; bot: string | null } {
  if (!ua) return { tipo: "robo", bot: "Sem identificação" };
  for (const [re, name] of AI_BOTS) if (re.test(ua)) return { tipo: "ia", bot: name };
  for (const [re, name] of SEARCH_BOTS) if (re.test(ua)) return { tipo: "busca", bot: name };
  if (/HeadlessChrome/i.test(ua)) return { tipo: "robo", bot: "Navegador automático" };
  if (/lighthouse|pagespeed|gtmetrix/i.test(ua)) return { tipo: "robo", bot: "Teste de velocidade" };
  if (/facebookexternalhit|Twitterbot|Slackbot|WhatsApp|TelegramBot|LinkedInBot|Discordbot|preview/i.test(ua))
    return { tipo: "robo", bot: "Prévia de link" };
  if (/uptime|pingdom|monitor/i.test(ua)) return { tipo: "robo", bot: "Monitor de disponibilidade" };
  if (/curl|wget|python|http-client|go-http|axios|node-fetch|java\/|okhttp|libwww|scrapy/i.test(ua))
    return { tipo: "robo", bot: "Script automático" };
  if (/bot|crawl|spider/i.test(ua)) return { tipo: "robo", bot: "Robô desconhecido" };
  return { tipo: "humano", bot: null };
}

export function summarizeBrowser(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung"
        : /Firefox|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome|CriOS/.test(ua)
            ? "Chrome"
            : /Safari/.test(ua)
              ? "Safari"
              : "Outro";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux|X11/.test(ua)
            ? "Linux"
            : "?";
  return `${browser} · ${os}`;
}

export interface VisitorRow {
  id: string;
  apelido: string;
  visitas: number;
  dias_ativos: number;
  apps: Array<{ app: string; n: number }> | null;
  primeiro: string;
  ultimo: string;
  idioma: string | null;
  fuso: string | null;
  tela: string | null;
  nav: string | null;
  pais: string | null;
  aparelhos: number;
}

export interface BotRow {
  bot: string;
  tipo: VisitorKind;
  visitas: number;
  ultimo: string;
  apps: string[] | null;
}

export interface VisitorSummary {
  tipos: Array<{ tipo: VisitorKind; visitantes: number; visitas: number }>;
  humanos: { total: number; novos: number; recorrentes: number; varios_aparelhos: number };
  por_dia: Array<{ dia: string; humanos: number; visitas: number; dono: number; robos: number }>;
  top: VisitorRow[];
  robos: BotRow[];
  por_app: Array<{ app: string; unicos: number; visitas: number }>;
}

export const SETUP_SQL = `-- Painel de acessos e ordenação dinâmica por lado da fita (javaijafoi.dev)
create schema if not exists analytics;

create table if not exists analytics.acessos_diarios (
  app text not null check (app ~ '^[a-z0-9-]{2,40}$'),
  dia date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  origem text not null default 'direto' check (origem in ('portfolio', 'direto')),
  hits integer not null default 0 check (hits >= 0),
  primary key (app, dia, origem)
);

create index if not exists idx_acessos_diarios_dia
  on analytics.acessos_diarios (dia desc);

create table if not exists analytics.config (
  chave text primary key,
  valor text not null
);

-- Troque 'TROQUE-PELA-MESMA-SENHA-DA-VERCEL' pela mesma senha definida em PAINEL_SENHA na Vercel:
insert into analytics.config (chave, valor)
values ('painel_hash', encode(sha256('TROQUE-PELA-MESMA-SENHA-DA-VERCEL'::bytea), 'hex'))
on conflict (chave) do update set valor = excluded.valor;

revoke all on schema analytics from public, anon, authenticated;
revoke all on all tables in schema analytics from public, anon, authenticated;

create or replace function public.javai_registrar_acesso(
  p_app text,
  p_origem text default 'direto'
)
returns void
language plpgsql
security definer
set search_path = analytics, public
as $$
declare
  v_origem text := case when p_origem = 'portfolio' then 'portfolio' else 'direto' end;
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_app is null or p_app !~ '^[a-z0-9-]{2,40}$' then
    raise exception 'app inválido';
  end if;

  insert into analytics.acessos_diarios (app, dia, origem, hits)
  values (p_app, v_dia, v_origem, 1)
  on conflict (app, dia, origem)
  do update set hits = analytics.acessos_diarios.hits + 1;
end;
$$;

create or replace function public.javai_ordem_acessos(
  p_dias integer default 30
)
returns text[]
language plpgsql
stable
security definer
set search_path = analytics, public
as $$
declare
  v_dias integer := greatest(1, least(coalesce(p_dias, 30), 365));
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inicio date := v_hoje - (v_dias - 1);
begin
  return coalesce((
    select array_agg(t.app order by t.periodo desc, t.total desc, t.app asc)
    from (
      select
        app,
        sum(hits)::bigint as total,
        coalesce(sum(hits) filter (where dia >= v_inicio), 0)::bigint as periodo
      from analytics.acessos_diarios
      group by app
      having sum(hits) > 0
    ) t
  ), array[]::text[]);
end;
$$;

drop function if exists public.javai_resumo_acessos(integer);

create or replace function public.javai_resumo_acessos(
  p_dias integer default 30,
  p_chave text default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path = analytics, public
as $$
declare
  v_dias integer := greatest(1, least(coalesce(p_dias, 30), 365));
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inicio date := v_hoje - (v_dias - 1);
  v_inicio_7 date := v_hoje - 6;
  v_hash text;
  v_placeholder text := encode(sha256('TROQUE-PELA-MESMA-SENHA-DA-VERCEL'::bytea), 'hex');
  v_input_hash text := encode(sha256(coalesce(p_chave, '')::bytea), 'hex');
begin
  select valor into v_hash from analytics.config where chave = 'painel_hash';

  if v_hash is null or v_hash = v_placeholder or v_input_hash <> v_hash then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'hoje', v_hoje,
    'dias', v_dias,
    'por_app', coalesce((
      select jsonb_agg(row_to_json(t) order by t.periodo desc, t.total desc, t.app asc)
      from (
        select
          app,
          sum(hits)::bigint as total,
          coalesce(sum(hits) filter (where dia >= v_inicio), 0)::bigint as periodo,
          coalesce(sum(hits) filter (where dia >= v_inicio_7), 0)::bigint as dias_7,
          coalesce(sum(hits) filter (where dia = v_hoje), 0)::bigint as hoje,
          coalesce(sum(hits) filter (where dia >= v_inicio and origem = 'portfolio'), 0)::bigint as via_portfolio,
          coalesce(sum(hits) filter (where dia >= v_inicio and origem = 'direto'), 0)::bigint as via_direto
        from analytics.acessos_diarios
        group by app
      ) t
    ), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(row_to_json(d) order by d.dia asc)
      from (
        select
          gs.dia::date as dia,
          coalesce(sum(a.hits), 0)::bigint as total,
          coalesce(sum(a.hits) filter (where a.origem = 'portfolio'), 0)::bigint as portfolio,
          coalesce(sum(a.hits) filter (where a.origem = 'direto'), 0)::bigint as direto
        from generate_series(v_inicio, v_hoje, interval '1 day') as gs(dia)
        left join analytics.acessos_diarios a on a.dia = gs.dia::date
        group by gs.dia::date
        order by gs.dia::date asc
      ) d
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.javai_registrar_acesso(text, text) from public;
grant execute on function public.javai_registrar_acesso(text, text) to anon, authenticated;

revoke all on function public.javai_ordem_acessos(integer) from public;
grant execute on function public.javai_ordem_acessos(integer) to anon, authenticated;

revoke all on function public.javai_resumo_acessos(integer, text) from public;
grant execute on function public.javai_resumo_acessos(integer, text) to anon, authenticated;`;
