-- Visitantes únicos, apelidos, robôs/IAs e acessos do dono (javaijafoi.dev)
-- Projeto Supabase xhncsuemwfybihpxzvfj. Guarda só hashes: nenhum IP é gravado.

create table if not exists analytics.visitantes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'humano' check (tipo in ('humano', 'dono', 'ia', 'busca', 'robo')),
  bot text,
  apelido text not null,
  vids text[] not null default '{}',
  fps text[] not null default '{}',
  idioma text,
  fuso text,
  tela text,
  nav text,
  pais text,
  primeiro timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  hits integer not null default 0
);

create index if not exists idx_visitantes_vids on analytics.visitantes using gin (vids);
create index if not exists idx_visitantes_fps on analytics.visitantes using gin (fps);
create index if not exists idx_visitantes_bot on analytics.visitantes (bot) where bot is not null;

create table if not exists analytics.visitas_diarias (
  visitante uuid not null references analytics.visitantes (id) on delete cascade,
  app text not null check (app ~ '^[a-z0-9-]{2,40}$'),
  dia date not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (visitante, app, dia)
);

create index if not exists idx_visitas_diarias_dia on analytics.visitas_diarias (dia desc);

alter table analytics.visitantes enable row level security;
alter table analytics.visitas_diarias enable row level security;
revoke all on analytics.visitantes, analytics.visitas_diarias from public, anon, authenticated;

-- Confere a senha do painel (mesmo hash que já existe em analytics.config)
create or replace function analytics.autorizado(p_chave text)
returns boolean
language plpgsql
stable
security definer
set search_path = analytics, public
as $$
declare
  v_hash text;
  v_placeholder text := encode(sha256('TROQUE-PELA-MESMA-SENHA-DA-VERCEL'::bytea), 'hex');
begin
  select valor into v_hash from analytics.config where chave = 'painel_hash';
  return v_hash is not null
    and v_hash <> v_placeholder
    and encode(sha256(coalesce(p_chave, '')::bytea), 'hex') = v_hash;
end;
$$;

revoke all on function analytics.autorizado(text) from public, anon, authenticated;

-- Apelido fictício e estável, sorteado pelo id do visitante
create or replace function analytics.gerar_apelido(p_id uuid)
returns text
language plpgsql
immutable
as $$
declare
  am text[] := array['Curioso','Sorrateiro','Ligeiro','Desconfiado','Faminto','Sonolento','Elegante','Teimoso','Misterioso','Saltitante','Barulhento','Pensativo','Valente','Trapalhão','Cósmico','Fofoqueiro','Atrapalhado','Dengoso','Pontual','Aventureiro','Zen','Brincalhão','Noturno','Radiante'];
  af text[] := array['Curiosa','Sorrateira','Ligeira','Desconfiada','Faminta','Sonolenta','Elegante','Teimosa','Misteriosa','Saltitante','Barulhenta','Pensativa','Valente','Trapalhona','Cósmica','Fofoqueira','Atrapalhada','Dengosa','Pontual','Aventureira','Zen','Brincalhona','Noturna','Radiante'];
  an text[] := array['Capivara:f','Jabuti:m','Tamanduá:m','Quati:m','Preguiça:f','Arara:f','Lontra:f','Bode:m','Pinguim:m','Gambá:m','Camaleão:m','Coruja:f','Ornitorrinco:m','Axolote:m','Lhama:f','Tatu:m','Sabiá:m','Siri:m','Jacaré:m','Mico:m','Raposa:f','Suricato:m','Pato:m','Sapo:m','Ouriço:m','Gaivota:f','Tucano:m','Urubu:m'];
  h bigint := abs(('x' || substr(md5(p_id::text), 1, 12))::bit(48)::bigint);
  v_animal text := an[(h % cardinality(an))::int + 1];
  j int := ((h / 97) % cardinality(am))::int + 1;
begin
  return split_part(v_animal, ':', 1) || ' ' ||
    case split_part(v_animal, ':', 2) when 'f' then af[j] else am[j] end;
end;
$$;

-- Registra uma visita (humano, dono, robô de IA, de busca ou outro)
create or replace function public.javai_registrar_visita(
  p_app text,
  p_origem text default 'direto',
  p_vid text default null,
  p_fp text default null,
  p_tipo text default 'humano',
  p_bot text default null,
  p_idioma text default null,
  p_fuso text default null,
  p_tela text default null,
  p_nav text default null,
  p_pais text default null
)
returns void
language plpgsql
security definer
set search_path = analytics, public
as $$
declare
  v_origem text := case when p_origem = 'portfolio' then 'portfolio' else 'direto' end;
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
  v_tipo text := case when p_tipo in ('ia', 'busca', 'robo') then p_tipo else 'humano' end;
  v_vid text := case when p_vid ~ '^[a-z0-9]{12,40}$' then p_vid end;
  v_fp text := case when p_fp ~ '^[a-f0-9]{16,64}$' then p_fp end;
  v_bot text := left(nullif(trim(coalesce(p_bot, '')), ''), 40);
  v_chave text;
  v_id uuid;
  v_tipo_final text := v_tipo;
  v_apelido text;
  v_n int := 1;
begin
  if p_app is null or p_app !~ '^[a-z0-9-]{2,40}$' then
    raise exception 'app inválido';
  end if;

  if v_tipo <> 'humano' then
    v_bot := coalesce(v_bot, 'Robô desconhecido');
    v_vid := null;
    v_chave := 'bot:' || v_bot;
  else
    v_bot := null;
    v_chave := coalesce(v_vid, v_fp);
  end if;

  if v_chave is not null then
    perform pg_advisory_xact_lock(hashtext(v_chave));

    if v_tipo <> 'humano' then
      select id into v_id from analytics.visitantes where bot = v_bot limit 1;
    else
      select id, tipo into v_id, v_tipo_final
      from analytics.visitantes
      where (v_vid is not null and v_vid = any (vids))
         or (v_fp is not null and v_fp = any (fps))
      order by (v_vid is not null and v_vid = any (vids)) desc, primeiro asc
      limit 1;
      v_tipo_final := coalesce(v_tipo_final, 'humano');
    end if;

    if v_id is null then
      v_id := gen_random_uuid();
      v_apelido := case when v_tipo <> 'humano' then v_bot else analytics.gerar_apelido(v_id) end;
      if v_tipo = 'humano' then
        while exists (select 1 from analytics.visitantes where apelido = v_apelido
                      or apelido like analytics.gerar_apelido(v_id) || ' %') and v_n < 50 loop
          v_n := v_n + 1;
          v_apelido := analytics.gerar_apelido(v_id) || ' ' || v_n;
        end loop;
      end if;
      insert into analytics.visitantes (id, tipo, bot, apelido, vids, fps, idioma, fuso, tela, nav, pais, hits)
      values (
        v_id, v_tipo, v_bot, v_apelido,
        case when v_vid is not null then array[v_vid] else '{}'::text[] end,
        case when v_fp is not null then array[v_fp] else '{}'::text[] end,
        left(p_idioma, 20), left(p_fuso, 60), left(p_tela, 30), left(p_nav, 60), left(p_pais, 2), 1
      );
    else
      update analytics.visitantes set
        hits = hits + 1,
        ultimo = now(),
        vids = case when v_vid is not null and not (v_vid = any (vids))
                    then (vids || v_vid)[greatest(1, cardinality(vids) - 6):] else vids end,
        fps = case when v_fp is not null and not (v_fp = any (fps))
                   then (fps || v_fp)[greatest(1, cardinality(fps) - 6):] else fps end,
        idioma = coalesce(left(p_idioma, 20), idioma),
        fuso = coalesce(left(p_fuso, 60), fuso),
        tela = coalesce(left(p_tela, 30), tela),
        nav = coalesce(left(p_nav, 60), nav),
        pais = coalesce(left(p_pais, 2), pais)
      where id = v_id;
    end if;

    insert into analytics.visitas_diarias (visitante, app, dia, hits)
    values (v_id, p_app, v_dia, 1)
    on conflict (visitante, app, dia)
    do update set hits = analytics.visitas_diarias.hits + 1;
  end if;

  -- O agregado que ordena a fita só conta pessoas de verdade (nem robôs, nem o dono)
  if v_tipo_final = 'humano' then
    insert into analytics.acessos_diarios (app, dia, origem, hits)
    values (p_app, v_dia, v_origem, 1)
    on conflict (app, dia, origem)
    do update set hits = analytics.acessos_diarios.hits + 1;
  end if;
end;
$$;

-- Marca este navegador como sendo do dono do painel (exige a senha)
create or replace function public.javai_marcar_dono(
  p_chave text,
  p_vid text default null,
  p_fp text default null
)
returns integer
language plpgsql
security definer
set search_path = analytics, public
as $$
declare
  v_vid text := case when p_vid ~ '^[a-z0-9]{12,40}$' then p_vid end;
  v_fp text := case when p_fp ~ '^[a-f0-9]{16,64}$' then p_fp end;
  v_n integer;
  v_id uuid;
begin
  if not analytics.autorizado(p_chave) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if v_vid is null and v_fp is null then
    return 0;
  end if;

  perform pg_advisory_xact_lock(hashtext(coalesce(v_vid, v_fp)));

  update analytics.visitantes set
    tipo = 'dono',
    apelido = 'Você (dono)',
    vids = case when v_vid is not null and not (v_vid = any (vids)) then (vids || v_vid)[greatest(1, cardinality(vids) - 6):] else vids end,
    fps = case when v_fp is not null and not (v_fp = any (fps)) then (fps || v_fp)[greatest(1, cardinality(fps) - 6):] else fps end
  where tipo in ('humano', 'dono')
    and ((v_vid is not null and v_vid = any (vids)) or (v_fp is not null and v_fp = any (fps)));
  get diagnostics v_n = row_count;

  if v_n = 0 then
    v_id := gen_random_uuid();
    insert into analytics.visitantes (id, tipo, apelido, vids, fps)
    values (v_id, 'dono', 'Você (dono)',
      case when v_vid is not null then array[v_vid] else '{}'::text[] end,
      case when v_fp is not null then array[v_fp] else '{}'::text[] end);
    v_n := 1;
  end if;
  return v_n;
end;
$$;

-- Resumo privado de visitantes (exige a senha)
create or replace function public.javai_resumo_visitantes(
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
begin
  if not analytics.autorizado(p_chave) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'hoje', v_hoje,
    'dias', v_dias,
    'tipos', coalesce((
      select jsonb_agg(row_to_json(t))
      from (
        select v.tipo, count(distinct v.id)::int as visitantes, sum(d.hits)::bigint as visitas
        from analytics.visitas_diarias d
        join analytics.visitantes v on v.id = d.visitante
        where d.dia >= v_inicio
        group by v.tipo
      ) t
    ), '[]'::jsonb),
    'humanos', (
      select jsonb_build_object(
        'total', count(*)::int,
        'novos', count(*) filter (where (v.primeiro at time zone 'America/Sao_Paulo')::date >= v_inicio)::int,
        'recorrentes', count(*) filter (where exists (
          select 1 from analytics.visitas_diarias d
          where d.visitante = v.id and d.dia >= v_inicio
          group by d.visitante having count(distinct d.dia) >= 2))::int,
        'varios_aparelhos', count(*) filter (where cardinality(v.vids) > 1)::int
      )
      from analytics.visitantes v where v.tipo = 'humano'
    ),
    'por_dia', coalesce((
      select jsonb_agg(row_to_json(x) order by x.dia)
      from (
        select gs.dia::date as dia,
          count(distinct d.visitante) filter (where v.tipo = 'humano')::int as humanos,
          coalesce(sum(d.hits) filter (where v.tipo = 'humano'), 0)::bigint as visitas,
          coalesce(sum(d.hits) filter (where v.tipo = 'dono'), 0)::bigint as dono,
          coalesce(sum(d.hits) filter (where v.tipo in ('ia', 'busca', 'robo')), 0)::bigint as robos
        from generate_series(v_inicio, v_hoje, interval '1 day') gs(dia)
        left join analytics.visitas_diarias d on d.dia = gs.dia::date
        left join analytics.visitantes v on v.id = d.visitante
        group by gs.dia::date
      ) x
    ), '[]'::jsonb),
    'top', coalesce((
      select jsonb_agg(row_to_json(t) order by t.visitas desc, t."ultimo" desc)
      from (
        select v.id, v.apelido, p.visitas, p.dias_ativos, p.apps, v.primeiro, v.ultimo,
               v.idioma, v.fuso, v.tela, v.nav, v.pais, cardinality(v.vids) as aparelhos
        from analytics.visitantes v
        join lateral (
          select sum(d.hits)::bigint as visitas,
                 count(distinct d.dia)::int as dias_ativos,
                 (select jsonb_agg(jsonb_build_object('app', a.app, 'n', a.n) order by a.n desc)
                  from (select app, sum(hits)::int as n from analytics.visitas_diarias
                        where visitante = v.id and dia >= v_inicio
                        group by app order by 2 desc limit 4) a) as apps
          from analytics.visitas_diarias d
          where d.visitante = v.id and d.dia >= v_inicio
        ) p on true
        where v.tipo = 'humano' and p.visitas > 0
        order by p.visitas desc, v.ultimo desc
        limit 20
      ) t
    ), '[]'::jsonb),
    'robos', coalesce((
      select jsonb_agg(row_to_json(t) order by t.visitas desc)
      from (
        select v.bot, v.tipo, sum(d.hits)::bigint as visitas, max(v.ultimo) as ultimo,
               (select jsonb_agg(distinct d2.app) from analytics.visitas_diarias d2
                where d2.visitante = v.id and d2.dia >= v_inicio) as apps
        from analytics.visitantes v
        join analytics.visitas_diarias d on d.visitante = v.id and d.dia >= v_inicio
        where v.tipo in ('ia', 'busca', 'robo')
        group by v.id, v.bot, v.tipo
        order by visitas desc
        limit 30
      ) t
    ), '[]'::jsonb),
    'por_app', coalesce((
      select jsonb_agg(row_to_json(t) order by t.unicos desc, t.visitas desc)
      from (
        select d.app,
               count(distinct d.visitante)::int as unicos,
               sum(d.hits)::bigint as visitas
        from analytics.visitas_diarias d
        join analytics.visitantes v on v.id = d.visitante and v.tipo = 'humano'
        where d.dia >= v_inicio
        group by d.app
      ) t
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.javai_registrar_visita(text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.javai_registrar_visita(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

revoke all on function public.javai_marcar_dono(text, text, text) from public;
grant execute on function public.javai_marcar_dono(text, text, text) to anon, authenticated;

revoke all on function public.javai_resumo_visitantes(integer, text) from public;
grant execute on function public.javai_resumo_visitantes(integer, text) to anon, authenticated;
