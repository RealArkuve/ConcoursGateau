begin;

create schema if not exists concoursq560;
revoke all on schema concoursq560 from public, anon, authenticated;

create table if not exists concoursq560.animators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists concoursq560.rounds (
  code text primary key check (code ~ '^[A-Z2-9]{6}$'),
  title text not null check (char_length(title) between 1 and 80),
  cakes text[] not null check (cardinality(cakes) between 2 and 20),
  status text not null default 'draft' check (status in ('draft','open','closed')),
  created_at timestamptz not null default now()
);
alter table concoursq560.rounds add column if not exists closed_at timestamptz;
create table if not exists concoursq560.ballots (
  round_code text not null references concoursq560.rounds(code) on delete cascade,
  voter_id uuid not null,
  choices integer[] not null check (cardinality(choices) = 4),
  primary key (round_code, voter_id)
);
alter table concoursq560.animators enable row level security;
alter table concoursq560.rounds enable row level security;
alter table concoursq560.ballots enable row level security;
revoke all on all tables in schema concoursq560 from public, anon, authenticated;

create or replace function public.ccq560_is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select coalesce((auth.jwt()->>'is_anonymous') = 'false', false)
    and exists (select 1 from concoursq560.animators where user_id = auth.uid());
$fn$;

create or replace function public.ccq560_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not public.ccq560_is_admin() then
    raise exception 'Accès animation requis.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', code, 'title', title, 'status', status)
      order by created_at desc, code)
    from concoursq560.rounds
  ), '[]'::jsonb);
end;
$fn$;

create or replace function public.ccq560_round(p_code text, p_manage boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  r concoursq560.rounds%rowtype;
  total bigint;
  scores jsonb;
begin
  if p_manage and not public.ccq560_is_admin() then
    raise exception 'Accès animation requis.' using errcode = '42501';
  end if;
  select * into r from concoursq560.rounds where code = upper(trim(p_code));
  if not found then return null; end if;
  if p_manage or r.status = 'closed' then
    select count(*) into total from concoursq560.ballots where round_code = r.code;
  end if;
  if r.status = 'closed' then
    with criterion_totals as (
      select cake, criterion, count(*) as points
      from concoursq560.ballots
      cross join lateral unnest(choices) with ordinality as choices_by_criterion(cake, criterion)
      where round_code = r.code
      group by cake, criterion
    ), cake_totals as (
      select cakes.cake, jsonb_agg(coalesce(points, 0) order by criteria.criterion) as points_by_criterion
      from generate_subscripts(r.cakes, 1) as cakes(cake)
      cross join generate_series(1, 4) as criteria(criterion)
      left join criterion_totals on criterion_totals.cake = cakes.cake and criterion_totals.criterion = criteria.criterion
      group by cakes.cake
    )
    select jsonb_agg(points_by_criterion order by cake) into scores from cake_totals;
  end if;
  return jsonb_build_object(
    'title', r.title, 'status', r.status, 'code', r.code,
    'cakes', case when r.status <> 'draft' or p_manage then to_jsonb(r.cakes) else '[]'::jsonb end,
    'voted', exists (select 1 from concoursq560.ballots where round_code = r.code and voter_id = auth.uid()),
    'total', total, 'scores', scores,
    'closedAt', extract(epoch from r.closed_at) * 1000,
    'serverNow', extract(epoch from statement_timestamp()) * 1000
  );
end;
$fn$;

create or replace function public.ccq560_create(p_title text, p_cakes text[])
returns text
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  clean_cakes text[];
begin
  if not public.ccq560_is_admin() then
    raise exception 'Accès animation requis.' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 80 then
    raise exception 'Donnez un nom à la manche (80 caractères maximum).';
  end if;
  if p_cakes is null or array_ndims(p_cakes) is distinct from 1
    or cardinality(p_cakes) not between 2 and 20
    or exists (select 1 from unnest(p_cakes) as c(name) where name is null or char_length(trim(name)) not between 1 and 70)
  then
    raise exception 'Ajoutez de 2 à 20 gâteaux, avec 70 caractères maximum par nom.';
  end if;
  select array_agg(trim(name) order by ord) into clean_cakes
    from unnest(p_cakes) with ordinality as c(name, ord);
  if (select count(distinct lower(name)) from unnest(clean_cakes) as c(name)) <> cardinality(clean_cakes) then
    raise exception 'Donnez un nom différent à chaque gâteau.';
  end if;
  for attempt in 1..10 loop
    select string_agg(substr(alphabet, 1 + (get_byte(uuid_send(seed), idx) % length(alphabet)), 1), '' order by idx)
      into new_code
      from (select gen_random_uuid() as seed) as entropy cross join generate_series(0, 5) as slots(idx);
    insert into concoursq560.rounds(code, title, cakes) values (new_code, trim(p_title), clean_cakes)
      on conflict (code) do nothing;
    if found then return new_code; end if;
  end loop;
  raise exception 'Impossible de générer un code. Réessayez.';
end;
$fn$;

create or replace function public.ccq560_transition(p_code text, p_next text)
returns void
language plpgsql volatile security definer set search_path = ''
as $fn$
begin
  if not public.ccq560_is_admin() then
    raise exception 'Accès animation requis.' using errcode = '42501';
  end if;
  if p_next = 'closed' then
    -- Take the same lock as the update before starting the shared countdown.
    perform 1 from concoursq560.rounds where code = p_code and status = 'open' for no key update;
  end if;
  update concoursq560.rounds
  set status = p_next, closed_at = case when p_next = 'closed' then clock_timestamp() end
  where code = p_code and (
    (status = 'draft' and p_next = 'open') or (status = 'open' and p_next = 'closed')
  );
  if not found then
    raise exception 'La manche a déjà changé d’état.';
  end if;
end;
$fn$;

create or replace function public.ccq560_vote(p_code text, p_choices integer[])
returns void
language plpgsql volatile security definer set search_path = ''
as $fn$
declare
  voter uuid := auth.uid();
  r concoursq560.rounds%rowtype;
begin
  if voter is null then raise exception 'Session de vote requise.' using errcode = '42501'; end if;
  -- Le verrou partagé empêche une clôture de dépasser un bulletin en cours.
  select * into r from concoursq560.rounds where code = p_code for share;
  if not found then raise exception 'Cette manche est introuvable.'; end if;
  if exists (select 1 from concoursq560.ballots where round_code = p_code and voter_id = voter) then return; end if;
  if r.status <> 'open' then raise exception 'Le vote est fermé.'; end if;
  if array_ndims(p_choices) is distinct from 1
    or array_lower(p_choices, 1) <> 1
    or cardinality(p_choices) <> 4
    or exists (select 1 from unnest(p_choices) as selected(cake) where cake is null or cake not between 1 and cardinality(r.cakes))
  then
    raise exception 'Choisissez un gâteau pour chacun des quatre critères.';
  end if;
  insert into concoursq560.ballots(round_code, voter_id, choices)
    values (p_code, voter, p_choices) on conflict (round_code, voter_id) do nothing;
end;
$fn$;

revoke all on function public.ccq560_is_admin(), public.ccq560_list(),
  public.ccq560_round(text, boolean), public.ccq560_create(text, text[]),
  public.ccq560_transition(text, text), public.ccq560_vote(text, integer[]) from public, anon, authenticated;
grant execute on function public.ccq560_is_admin(), public.ccq560_round(text, boolean) to anon, authenticated;
grant execute on function public.ccq560_list(), public.ccq560_create(text, text[]),
  public.ccq560_transition(text, text), public.ccq560_vote(text, integer[]) to authenticated;

notify pgrst, 'reload schema';
commit;
