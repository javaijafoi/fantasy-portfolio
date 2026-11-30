-- Painel de acessos e ordenação dinâmica por lado da fita (javaijafoi.dev)
-- Execute este script no SQL Editor do projeto Supabase xhncsuemwfybihpxzvfj.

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

create or replace function public.javai_resumo_acessos(
  p_dias integer default 30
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
begin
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

revoke all on function public.javai_resumo_acessos(integer) from public;
grant execute on function public.javai_resumo_acesso(integer) to anon, authenticated;
