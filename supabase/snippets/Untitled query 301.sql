-- Fundación Luker · Centro de capacitación. Pega TODO en SQL Editor y pulsa Run (es seguro repetirlo).
-- Los correos de Auth se limitan a los dominios corporativos autorizados indicados abajo.

create table if not exists public.slides (id text primary key, data jsonb not null, updated_at timestamptz default now());
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text not null default '',
  role text not null default 'aplicador' check (role in ('admin', 'aplicador', 'coordinador')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.teams (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);
insert into public.teams (id, name) values
  ('atal', 'ATAL · Lenguaje'),
  ('atm', 'ATM · Matemáticas')
on conflict (id) do update set name = excluded.name;
create table if not exists public.team_memberships (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  team_id text not null references public.teams(id) on delete cascade,
  assigned_by uuid references public.profiles(user_id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, team_id)
);
create table if not exists public.coordinator_applicator_assignments (
  coordinator_user_id uuid not null references public.profiles(user_id) on delete cascade,
  applicator_user_id uuid not null references public.profiles(user_id) on delete cascade,
  assigned_by uuid references public.profiles(user_id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (coordinator_user_id, applicator_user_id),
  check (coordinator_user_id <> applicator_user_id)
);
create index if not exists coordinator_applicator_by_applicator_idx
  on public.coordinator_applicator_assignments (applicator_user_id);
alter table public.profiles add column if not exists email text;
update public.profiles p
set email = u.email
from auth.users u
where p.user_id = u.id and p.email is null and u.email is not null;
create unique index if not exists profiles_email_unique on public.profiles (email) where email is not null;
create table if not exists public.responsibles (
  email text primary key,
  full_name text not null,
  role text not null check (role in ('Tutora', 'Asesora')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.programs (
  id text primary key,
  name text not null,
  description text not null default '',
  color text not null default '#0c84b4',
  icon text not null default 'mesa',
  team_id text references public.teams(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.programs add column if not exists team_id text references public.teams(id) on delete set null;
alter table public.programs drop constraint if exists programs_icon_check;
alter table public.programs add constraint programs_icon_check
  check (icon in ('sispar', 'alen', 'mesa', 'almera', 'book', 'calculator'));
create table if not exists public.guides (
  id text primary key,
  program_id text not null references public.programs(id) on delete cascade,
  title text not null,
  description text not null default '',
  sort_order integer not null default 0,
  steps jsonb not null default '[]'::jsonb,
  visible_to_roles text[] not null default array['aplicador', 'coordinador']::text[]
    check (
      cardinality(visible_to_roles) > 0
      and visible_to_roles <@ array['aplicador', 'coordinador']::text[]
    ),
  video_storage_path text,
  video_external_url text,
  embed_url text,
  source_link text,
  cover_url text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.guides add column if not exists quiz_questions jsonb not null default '[]'::jsonb;
alter table public.guides drop constraint if exists guides_quiz_questions_check;
alter table public.guides add constraint guides_quiz_questions_check
  check (jsonb_typeof(quiz_questions) = 'array' and jsonb_array_length(quiz_questions) <= 2);
alter table public.guides add column if not exists visible_to_teams text[] not null default array[]::text[];
alter table public.guides drop constraint if exists guides_visible_to_teams_check;
alter table public.guides add constraint guides_visible_to_teams_check
  check (visible_to_teams <@ array['atal', 'atm']::text[]);
create table if not exists public.guide_quiz_keys (
  guide_id text primary key references public.guides(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  updated_at timestamptz not null default now()
);
create table if not exists public.guide_quiz_results (
  guide_id text not null references public.guides(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  attempts integer not null default 0 check (attempts >= 0),
  best_correct_count integer not null default 0 check (best_correct_count >= 0),
  passed boolean not null default false,
  last_attempt_at timestamptz,
  completed_at timestamptz,
  primary key (guide_id, user_id)
);
create table if not exists public.user_program_assignments (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  program_id text not null references public.programs(id) on delete cascade,
  assigned_by uuid references public.profiles(user_id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, program_id)
);
create index if not exists guides_program_order_idx on public.guides (program_id, sort_order);
create unique index if not exists guides_program_order_unique on public.guides (program_id, sort_order);
create index if not exists assignments_program_user_idx on public.user_program_assignments (program_id, user_id);
create index if not exists team_memberships_team_user_idx on public.team_memberships (team_id, user_id);
create index if not exists programs_team_idx on public.programs (team_id);
alter table public.slides enable row level security;
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_memberships enable row level security;
alter table public.coordinator_applicator_assignments enable row level security;
alter table public.responsibles enable row level security;
alter table public.programs enable row level security;
alter table public.guides enable row level security;
alter table public.guide_quiz_keys enable row level security;
alter table public.guide_quiz_results enable row level security;
alter table public.user_program_assignments enable row level security;

create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable
as $$
  select exists (
      select 1 from public.admins a
      where a.user_id = auth.uid()
        and not exists (
          select 1 from public.profiles p
          where p.user_id = a.user_id and not p.active
        )
    )
    or exists (
      select 1 from public.profiles
      where user_id = auth.uid() and role = 'admin' and active
    )
$$;

create or replace function public.current_user_role() returns text
language sql security definer set search_path = public stable
as $$
  select case
    when public.is_admin() then 'admin'
    else (
      select role from public.profiles
      where user_id = auth.uid() and active
    )
  end
$$;

create or replace function public.has_program_access(requested_program_id text) returns boolean
language sql security definer set search_path = public stable
as $$
  select public.is_admin() or (
    exists (select 1 from public.profiles where user_id = auth.uid() and active)
    and exists (
      select 1 from public.programs
      where id = requested_program_id and is_active
    )
    and exists (
      select 1
      from public.user_program_assignments
      where user_id = auth.uid() and program_id = requested_program_id
    )
  )
$$;

create or replace function public.has_team_access(requested_team_id text) returns boolean
language sql security definer set search_path = public stable
as $$
  select public.is_admin() or (
    public.current_user_role() = 'coordinador'
    and exists (
      select 1
      from public.team_memberships
      where user_id = auth.uid() and team_id = requested_team_id
    )
  )
$$;

create or replace function public.is_team_member(requested_team_id text) returns boolean
language sql security definer set search_path = public stable
as $$
  select public.is_admin() or exists (
    select 1
    from public.team_memberships
    where user_id = auth.uid() and team_id = requested_team_id
  )
$$;

drop policy if exists "profiles_self_or_admin_read" on public.profiles;
create policy "profiles_self_or_admin_read" on public.profiles for select to authenticated
using (user_id = auth.uid() or public.is_admin());
drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles for update to authenticated
using (public.is_admin()) with check (public.is_admin());
grant select, update on public.profiles to authenticated;
revoke all on public.profiles from anon;

drop policy if exists "teams_member_read" on public.teams;
create policy "teams_member_read" on public.teams for select to authenticated
using (public.is_admin() or public.has_team_access(id));
grant select on public.teams to authenticated;
revoke all on public.teams from anon;

drop policy if exists "team_memberships_scoped_read" on public.team_memberships;
create policy "team_memberships_scoped_read" on public.team_memberships for select to authenticated
using (user_id = auth.uid() or public.is_admin() or public.has_team_access(team_id));
grant select on public.team_memberships to authenticated;
revoke all on public.team_memberships from anon;

drop policy if exists "coordinator_applicator_assignments_scoped_read" on public.coordinator_applicator_assignments;
create policy "coordinator_applicator_assignments_scoped_read" on public.coordinator_applicator_assignments
for select to authenticated
using (public.is_admin() or coordinator_user_id = auth.uid());
grant select on public.coordinator_applicator_assignments to authenticated;
revoke all on public.coordinator_applicator_assignments from anon;
revoke insert, update, delete on public.coordinator_applicator_assignments from authenticated;

drop policy if exists "programs_assigned_read" on public.programs;
create policy "programs_assigned_read" on public.programs for select to authenticated
using (public.is_admin() or (is_active and public.has_program_access(id)));
drop policy if exists "programs_admin_write" on public.programs;
create policy "programs_admin_write" on public.programs for all to authenticated
using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.programs to authenticated;
revoke all on public.programs from anon;

drop policy if exists "guides_route_read" on public.guides;
create policy "guides_route_read" on public.guides for select to authenticated
using (
  public.is_admin()
  or (
    is_published
    and public.has_program_access(program_id)
    and (
      cardinality(visible_to_teams) = 0
      or exists (
        select 1
        from unnest(visible_to_teams) as visible_team(team_id)
        where public.is_team_member(visible_team.team_id)
      )
    )
    and (
      visible_to_roles @> array[public.current_user_role()]
      or public.current_user_role() = 'coordinador'
    )
  )
);
drop policy if exists "guides_admin_write" on public.guides;
create policy "guides_admin_write" on public.guides for all to authenticated
using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.guides to authenticated;
revoke all on public.guides from anon;

drop policy if exists "guide_quiz_keys_admin_read" on public.guide_quiz_keys;
create policy "guide_quiz_keys_admin_read" on public.guide_quiz_keys for select to authenticated
using (public.is_admin());
drop policy if exists "guide_quiz_results_owner_read" on public.guide_quiz_results;
create policy "guide_quiz_results_owner_read" on public.guide_quiz_results for select to authenticated
using (user_id = auth.uid() or public.is_admin());
revoke all on public.guide_quiz_keys, public.guide_quiz_results from public, anon, authenticated;
grant select on public.guide_quiz_keys, public.guide_quiz_results to authenticated;

drop policy if exists "assignments_self_or_admin_read" on public.user_program_assignments;
create policy "assignments_self_or_admin_read" on public.user_program_assignments for select to authenticated
using (
  (user_id = auth.uid() and public.current_user_role() is not null)
  or public.is_admin()
  or (
    public.current_user_role() = 'coordinador'
    and exists (
      select 1 from public.team_memberships target_team
      where target_team.user_id = user_program_assignments.user_id
        and public.has_team_access(target_team.team_id)
        and public.has_program_access(user_program_assignments.program_id)
    )
  )
);
drop policy if exists "assignments_admin_write" on public.user_program_assignments;
create policy "assignments_admin_write" on public.user_program_assignments for all to authenticated
using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.user_program_assignments to authenticated;
revoke all on public.user_program_assignments from anon;

drop function if exists public.admin_set_user_access(uuid, text, text, boolean, text[]);
create or replace function public.admin_set_user_access(
  target_user_id uuid,
  new_full_name text,
  new_role text,
  new_active boolean,
  assigned_program_ids text[],
  assigned_team_ids text[]
) returns void
language plpgsql security definer set search_path = public as $$
declare
  unique_program_ids text[];
  unique_team_ids text[];
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede modificar usuarios y aplicaciones';
  end if;
  perform pg_advisory_xact_lock(753, 1);
  if new_full_name is null or trim(new_full_name) = '' then
    raise exception 'El nombre del usuario es obligatorio';
  end if;
  if new_role is null or new_role not in ('admin', 'aplicador', 'coordinador') then
    raise exception 'El rol solicitado no es válido';
  end if;
  if not exists (select 1 from public.profiles where user_id = target_user_id) then
    raise exception 'El perfil del usuario no existe';
  end if;
  if exists (
    select 1 from public.profiles
    where user_id = target_user_id and role = 'admin' and active
  ) and (new_role <> 'admin' or not new_active)
    and (select count(*) from public.profiles where role = 'admin' and active) <= 1 then
    raise exception 'No se puede quitar el acceso del único administrador activo';
  end if;

  select coalesce(array_agg(distinct requested_id), array[]::text[])
  into unique_program_ids
  from unnest(coalesce(assigned_program_ids, array[]::text[])) requested_id;
  if cardinality(unique_program_ids) <> cardinality(coalesce(assigned_program_ids, array[]::text[])) then
    raise exception 'La lista contiene aplicaciones duplicadas';
  end if;
  if exists (
    select 1 from unnest(unique_program_ids) requested_id
    where not exists (select 1 from public.programs p where p.id = requested_id and p.is_active)
  ) then
    raise exception 'Una de las aplicaciones no existe o está inactiva';
  end if;
  select coalesce(array_agg(distinct requested_id), array[]::text[])
  into unique_team_ids
  from unnest(coalesce(assigned_team_ids, array[]::text[])) requested_id;
  if cardinality(unique_team_ids) <> cardinality(coalesce(assigned_team_ids, array[]::text[])) then
    raise exception 'La lista contiene equipos duplicados';
  end if;
  if exists (
    select 1 from unnest(unique_team_ids) requested_id
    where not exists (select 1 from public.teams t where t.id = requested_id)
  ) then
    raise exception 'Uno de los equipos no existe';
  end if;

  update public.profiles
  set full_name = trim(new_full_name), role = new_role, active = new_active, updated_at = now()
  where user_id = target_user_id;

  delete from public.user_program_assignments where user_id = target_user_id;
  insert into public.user_program_assignments (user_id, program_id, assigned_by)
  select target_user_id, requested_id, auth.uid()
  from unnest(unique_program_ids) requested_id;
  delete from public.team_memberships where user_id = target_user_id;
  insert into public.team_memberships (user_id, team_id, assigned_by)
  select target_user_id, requested_id, auth.uid()
  from unnest(unique_team_ids) requested_id;
end $$;
revoke all on function public.admin_set_user_access(uuid, text, text, boolean, text[], text[]) from public, anon;
grant execute on function public.admin_set_user_access(uuid, text, text, boolean, text[], text[]) to authenticated;

create or replace function public.coordinator_set_program_assignment(
  target_user_id uuid,
  requested_program_id text,
  should_assign boolean
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_user_role() <> 'coordinador' then
    raise exception 'Solo un coordinador activo puede asignar rutas de su equipo';
  end if;
  if not exists (
    select 1 from public.programs
    where id = requested_program_id and is_active
  ) or not public.has_program_access(requested_program_id) then
    raise exception 'No tienes permiso para gestionar esta ruta';
  end if;
  if not exists (
    select 1 from public.profiles
    where user_id = target_user_id and role = 'aplicador' and active
  ) or not exists (
    select 1 from public.team_memberships target_team
    where target_team.user_id = target_user_id
      and public.has_team_access(target_team.team_id)
  ) then
    raise exception 'El aplicador no pertenece a tu equipo activo';
  end if;

  if should_assign then
    insert into public.user_program_assignments (user_id, program_id, assigned_by)
    values (target_user_id, requested_program_id, auth.uid())
    on conflict (user_id, program_id) do nothing;
  else
    delete from public.user_program_assignments
    where user_id = target_user_id and program_id = requested_program_id;
  end if;
end $$;
revoke all on function public.coordinator_set_program_assignment(uuid, text, boolean) from public, anon;
grant execute on function public.coordinator_set_program_assignment(uuid, text, boolean) to authenticated;

insert into public.programs (id, name, description, color, icon, sort_order, team_id) values
  ('sispar', 'SISPAR', 'Rutas de capacitación para aplicadores, coordinadores y administradores.', '#f2a900', 'sispar', 1, null),
  ('almera', 'ALMERA', 'Rutas de capacitación para la aplicación móvil y el portal web.', '#3a9d3a', 'almera', 2, null),
  ('mesa', 'Mesa de Servicio', 'Rutas para solicitar y consultar apoyo operativo.', '#0c84b4', 'mesa', 3, null)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  color = excluded.color,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  team_id = excluded.team_id,
  is_active = true;

insert into public.team_memberships (user_id, team_id, assigned_by, assigned_at)
select user_id, program_id, assigned_by, assigned_at
from public.user_program_assignments
where program_id in ('atal', 'atm')
on conflict (user_id, team_id) do nothing;

insert into public.user_program_assignments (user_id, program_id, assigned_by, assigned_at)
select membership.user_id, target.program_id, membership.assigned_by, membership.assigned_at
from public.team_memberships membership
cross join (values ('sispar'), ('almera'), ('mesa')) as target(program_id)
where membership.team_id in ('atal', 'atm')
on conflict (user_id, program_id) do nothing;

with legacy_guides as (
  select
    id,
    program_id as team_id,
    row_number() over (
      order by case program_id when 'atal' then 1 else 2 end, sort_order, id
    )::integer as sequence
  from public.guides
  where program_id in ('atal', 'atm')
),
almera_order as (
  select coalesce(max(sort_order), 0) as last_order
  from public.guides
  where program_id = 'almera'
)
update public.guides guide
set program_id = 'almera',
    sort_order = almera_order.last_order + legacy_guides.sequence,
    visible_to_teams = array[legacy_guides.team_id],
    title = coalesce(
      nullif(btrim(regexp_replace(guide.title, '^\s*(gu[ií]a\s+)?(atal|atm)(\s*[-:]\s*|\s+)?', '', 'i')), ''),
      'Contenido ALMERA ' || legacy_guides.sequence
    ),
    updated_at = now()
from legacy_guides, almera_order
where guide.id = legacy_guides.id;

delete from public.user_program_assignments where program_id in ('atal', 'atm');
update public.programs
set is_active = false, team_id = null, updated_at = now()
where id in ('atal', 'atm');

insert into public.guides (
  id, program_id, title, description, sort_order, steps, visible_to_roles, is_published
) values
  ('sispar-aplicar-instrumento', 'sispar', 'Aplicar un instrumento (app y web)', 'Ruta de aplicación del instrumento desde la aplicación móvil y el portal web. Video pendiente de producción.', 1, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('sispar-liberar-capturas', 'sispar', 'Liberar capturas', 'Guía para el proceso de liberación de capturas. Video pendiente de producción.', 2, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('sispar-lista-agenda', 'sispar', 'Consultar la lista de agenda', 'Guía para consultar la agenda de aplicaciones. Video pendiente de producción.', 3, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('sispar-reportar-novedades', 'sispar', 'Reportar novedades', 'Guía para reportar novedades durante la aplicación. Video pendiente de producción.', 4, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('sispar-no-asistencia', 'sispar', 'Registrar opciones de no asistencia', 'Guía sobre el registro de no asistencia. Video pendiente de producción.', 5, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('sispar-gestion-operativa', 'sispar', 'Gestión operativa', 'Ruta de gestión operativa para coordinadores. Video pendiente de producción.', 6, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['coordinador'], true),
  ('sispar-gestionar-aplicaciones', 'sispar', 'Gestionar aplicaciones', 'Guía de coordinación y gestión de aplicaciones. Video pendiente de producción.', 7, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['coordinador'], true),
  ('sispar-equipo-jornada-campo', 'sispar', 'Gestionar el equipo de jornada de campo', 'Guía para la gestión del equipo de campo. Video pendiente de producción.', 8, '["Procedimiento pendiente de validación con el equipo SISPAR."]'::jsonb, array['coordinador'], true),
  ('almera-sincronizacion-app', 'almera', 'Sincronizar desde la aplicación móvil', 'Ruta de sincronización de información en la aplicación. Video pendiente de producción.', 1, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-muestras', 'almera', 'Consultar muestras', 'Guía de consulta de muestras desde la aplicación. Video pendiente de producción.', 2, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-instrumentos', 'almera', 'Consultar instrumentos', 'Guía de instrumentos en la aplicación. Video pendiente de producción.', 3, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-cache-conexion-sesion', 'almera', 'Borrar caché, revisar conexión y cerrar sesión', 'Guía de soporte básico para la aplicación móvil. Video pendiente de producción.', 4, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-portal-muestras', 'almera', 'Visualizar muestras cargadas en el portal web', 'Guía de consulta de información cargada en el portal. Video pendiente de producción.', 5, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-edicion-modo-lectura', 'almera', 'Editar muestras y usar el modo de lectura', 'Guía de edición y consulta en modo de lectura. Video pendiente de producción.', 6, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-descargar-informacion', 'almera', 'Descargar información cargada', 'Guía para descargar información desde el portal web. Video pendiente de producción.', 7, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('almera-filtrar-ordenar-seleccionar', 'almera', 'Usar filtros, orden y selección', 'Guía de usabilidad de la plataforma web. Video pendiente de producción.', 8, '["Procedimiento pendiente de validación con el equipo ALMERA."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('mesa-solicitar-apoyo', 'mesa', 'Solicitar apoyo en la Mesa de Servicio', 'Guía para solicitar apoyo al equipo de servicio. Video pendiente de producción.', 1, '["Procedimiento pendiente de validación con el equipo de servicio."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('mesa-precarga-estudiantes', 'mesa', 'Solicitar una precarga de estudiantes', 'Ruta para solicitar apoyo con la precarga. Video pendiente de producción.', 2, '["Procedimiento pendiente de validación con el equipo de servicio."]'::jsonb, array['aplicador', 'coordinador'], true),
  ('mesa-ajustes-muestras', 'mesa', 'Solicitar ajustes de muestras', 'Ruta para solicitar el retiro, corrección, creación o eliminación de una muestra. Video pendiente de producción.', 3, '["Procedimiento pendiente de validación con el equipo de servicio."]'::jsonb, array['aplicador', 'coordinador'], true)
on conflict (id) do nothing;

update public.guides
set title = 'Solicitar apoyo en la Mesa de Servicio'
where id = 'mesa-solicitar-apoyo' and program_id = 'mesa';

delete from public.guides
where program_id = 'almera'
  and (
    id like 'almera-atm-%'
    or id like 'almera-atal-%'
    or lower(title) in (
      'formativas', 'remediación', 'remediacion', 'kalulu',
      'lectómetros', 'lectometros', 'eval_mul', 'formativa'
    )
  );

update public.guides
set visible_to_teams = array[]::text[],
    updated_at = now()
where program_id = 'almera';

drop policy if exists "slides_read" on public.slides;
create policy "slides_read" on public.slides for select to authenticated using (public.is_admin());
drop policy if exists "slides_write" on public.slides;
create policy "slides_write" on public.slides for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.slides to authenticated;
revoke all on public.slides from anon;
drop policy if exists "admins_self" on public.admins;
drop policy if exists "admins_self_or_admin" on public.admins;
create policy "admins_self_or_admin" on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
grant select on public.admins to authenticated;
revoke all on public.admins from anon;
drop policy if exists "responsibles_admin_all" on public.responsibles;
create policy "responsibles_admin_all" on public.responsibles for all to authenticated
using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.responsibles to authenticated;
revoke all on public.responsibles from anon;

insert into storage.buckets (id, name, public, file_size_limit) values ('videos', 'videos', false, 52428800)
on conflict (id) do update set public = false;
insert into storage.buckets (id, name, public, file_size_limit) values ('covers', 'covers', true, 10485760)
on conflict (id) do update set public = true;
drop policy if exists "covers_read" on storage.objects;
create policy "covers_read" on storage.objects for select using (bucket_id = 'covers');
drop policy if exists "covers_ins" on storage.objects;
create policy "covers_ins" on storage.objects for insert to authenticated with check (bucket_id = 'covers' and public.is_admin());
drop policy if exists "covers_upd" on storage.objects;
create policy "covers_upd" on storage.objects for update to authenticated using (bucket_id = 'covers' and public.is_admin()) with check (bucket_id = 'covers' and public.is_admin());
drop policy if exists "covers_del" on storage.objects;
create policy "covers_del" on storage.objects for delete to authenticated using (bucket_id = 'covers' and public.is_admin());
drop policy if exists "videos_read" on storage.objects;
create policy "videos_read" on storage.objects for select to authenticated
using (
  bucket_id = 'videos'
  and (
    public.is_admin()
    or exists (
      select 1 from public.guides g
      where g.video_storage_path = storage.objects.name
        and g.is_published
        and public.has_program_access(g.program_id)
        and (
          cardinality(g.visible_to_teams) = 0
          or exists (
            select 1
            from unnest(g.visible_to_teams) as visible_team(team_id)
            where public.is_team_member(visible_team.team_id)
          )
        )
        and (
          g.visible_to_roles @> array[public.current_user_role()]
          or public.current_user_role() = 'coordinador'
        )
    )
  )
);
drop policy if exists "videos_ins" on storage.objects;
create policy "videos_ins" on storage.objects for insert to authenticated with check (bucket_id = 'videos' and public.is_admin());
drop policy if exists "videos_upd" on storage.objects;
create policy "videos_upd" on storage.objects for update to authenticated using (bucket_id = 'videos' and public.is_admin()) with check (bucket_id = 'videos' and public.is_admin());
drop policy if exists "videos_del" on storage.objects;
create policy "videos_del" on storage.objects for delete to authenticated using (bucket_id = 'videos' and public.is_admin());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'slides'
    ) then
    alter publication supabase_realtime add table public.slides;
  end if;
end $$;

-- ===== SEGUIMIENTO: quién ingresó y qué vio =====
create table if not exists public.visits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null, first_at timestamptz default now(), last_at timestamptz default now());
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  event_type text not null check (
    event_type in ('session_started', 'session_resumed', 'session_ended', 'report_exported')
  ),
  created_at timestamptz not null default now()
);
create index if not exists audit_events_user_created_idx
  on public.audit_events (user_id, created_at desc);
create table if not exists public.progress (
  user_id uuid references auth.users(id) on delete cascade,
  email text not null, program_id text not null, slide_id text not null, slide_title text,
  seconds real default 0, duration real default 0, percent real default 0, completed boolean default false,
  steps_completed jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now(), primary key (user_id, slide_id));
alter table public.progress add column if not exists steps_completed jsonb not null default '[]'::jsonb;
-- La normalización de datos históricos no es un registro de avance de usuario.
drop trigger if exists validate_guide_progress_before_write on public.progress;
update public.progress
set seconds = coalesce(seconds, 0),
    duration = coalesce(duration, 0),
    percent = coalesce(percent, 0),
    completed = coalesce(completed, false),
    updated_at = coalesce(updated_at, now());
alter table public.visits enable row level security;
alter table public.audit_events enable row level security;
alter table public.progress enable row level security;

create or replace function public.can_view_progress(requested_user_id uuid, requested_program_id text) returns boolean
language sql security definer set search_path = public stable
as $$
  select public.is_admin()
    or (
      public.current_user_role() is not null
      and public.has_program_access(requested_program_id)
      and (
        requested_user_id = auth.uid()
        or (
          public.current_user_role() = 'coordinador'
          and exists (
            select 1 from public.team_memberships target_team
            where target_team.user_id = requested_user_id
              and public.has_team_access(target_team.team_id)
          )
        )
      )
    )
$$;

create or replace function public.can_view_user_activity(requested_user_id uuid) returns boolean
language sql security definer set search_path = public stable
as $$
  select public.is_admin()
    or (
      public.current_user_role() is not null
      and (
        requested_user_id = auth.uid()
        or (
          public.current_user_role() = 'coordinador'
          and exists (
            select 1
            from public.team_memberships target_team
            where target_team.user_id = requested_user_id
              and public.has_team_access(target_team.team_id)
          )
        )
      )
    )
$$;

create or replace function public.record_audit_event(requested_event_type text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.current_user_role() is null then
    raise exception 'Se requiere una cuenta activa para registrar actividad.';
  end if;
  if requested_event_type not in ('session_started', 'session_resumed', 'session_ended', 'report_exported') then
    raise exception 'El tipo de evento de auditoría no es válido.';
  end if;
  insert into public.audit_events (user_id, event_type)
  values (auth.uid(), requested_event_type);
end $$;
revoke all on function public.record_audit_event(text) from public, anon;
grant execute on function public.record_audit_event(text) to authenticated;

drop policy if exists "profiles_coordinator_team_read" on public.profiles;
create policy "profiles_coordinator_team_read" on public.profiles for select to authenticated
using (
  public.current_user_role() = 'coordinador'
  and exists (
    select 1 from public.team_memberships team_access
    where team_access.user_id = profiles.user_id
      and public.has_team_access(team_access.team_id)
  )
);

create or replace function public.validate_guide_progress() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  guide_row public.guides%rowtype;
  previous_percent real := 0;
  previous_completed boolean := false;
begin
  select * into guide_row
  from public.guides
  where id = new.slide_id;

  if not found then
    raise exception 'La guía no existe o fue retirada del catálogo';
  end if;

  if not public.is_admin() then
    if new.user_id <> auth.uid()
      or not guide_row.is_published
      or not (
        guide_row.visible_to_roles @> array[public.current_user_role()]
        or (
          public.current_user_role() = 'coordinador'
          and guide_row.visible_to_roles @> array['aplicador']
        )
      )
      or not public.has_program_access(guide_row.program_id)
      or (
        cardinality(guide_row.visible_to_teams) > 0
        and not exists (
          select 1
          from unnest(guide_row.visible_to_teams) as visible_team(team_id)
          where public.is_team_member(visible_team.team_id)
        )
      ) then
      raise exception 'No tienes permiso para registrar avance en esta guía';
    end if;

    if exists (
      select 1
      from public.guides previous_guide
      where previous_guide.program_id = guide_row.program_id
        and previous_guide.is_published
        and (
          previous_guide.visible_to_roles @> array[public.current_user_role()]
          or (
            public.current_user_role() = 'coordinador'
            and previous_guide.visible_to_roles @> array['aplicador']
          )
        )
        and (
          cardinality(previous_guide.visible_to_teams) = 0
          or exists (
            select 1
            from unnest(previous_guide.visible_to_teams) as visible_team(team_id)
            where public.is_team_member(visible_team.team_id)
          )
        )
        and previous_guide.sort_order < guide_row.sort_order
        and not exists (
          select 1 from public.progress previous_progress
          where previous_progress.user_id = new.user_id
            and previous_progress.slide_id = previous_guide.id
            and previous_progress.completed
        )
    ) then
      raise exception 'Completa las guías anteriores para desbloquear esta ruta';
    end if;
  end if;

  if new.duration is null or new.duration <= 0 then
    raise exception 'La duración del video no es válida';
  end if;

  select percent, completed into previous_percent, previous_completed
  from public.progress
  where user_id = new.user_id and slide_id = new.slide_id;

  new.program_id := guide_row.program_id;
  new.slide_title := guide_row.title;
  new.email := coalesce(auth.jwt() ->> 'email', new.email);
  new.seconds := least(new.duration, greatest(0, coalesce(new.seconds, 0)));
  new.percent := greatest(
    coalesce(previous_percent, 0),
    least(100, round((new.seconds / new.duration * 100)::numeric, 2)::real)
  );
  if jsonb_array_length(guide_row.quiz_questions) = 0 then
    new.completed := coalesce(previous_completed, false) or new.percent >= 90;
  else
    select exists (
      select 1
      from public.guide_quiz_results quiz_result
      where quiz_result.guide_id = guide_row.id
        and quiz_result.user_id = new.user_id
        and quiz_result.passed
    ) into new.completed;
  end if;
  new.updated_at := now();
  if new.completed then new.seconds := 0; end if;
  return new;
end $$;
drop trigger if exists validate_guide_progress_before_write on public.progress;
create trigger validate_guide_progress_before_write
before insert or update on public.progress
for each row execute function public.validate_guide_progress();

create or replace function public.admin_save_guide_quiz(target_guide_id text, question_data jsonb)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  current_questions jsonb;
  current_answers jsonb;
  public_questions jsonb := '[]'::jsonb;
  private_answers jsonb := '[]'::jsonb;
  question_item jsonb;
  option_item jsonb;
  prompt_text text;
  option_text text;
  explanation_text text;
  options_json jsonb;
  answer_index integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede configurar preguntas';
  end if;
  if question_data is null
    or jsonb_typeof(question_data) is distinct from 'array'
    or jsonb_array_length(question_data) > 2 then
    raise exception 'La evaluación debe tener entre 0 y 2 preguntas';
  end if;

  select quiz_questions into current_questions
  from public.guides where id = target_guide_id;
  if not found then
    raise exception 'La guía no existe';
  end if;
  select answers into current_answers
  from public.guide_quiz_keys where guide_id = target_guide_id;
  current_answers := coalesce(current_answers, '[]'::jsonb);

  for question_item in
    select value from jsonb_array_elements(question_data) as item(value)
  loop
    if jsonb_typeof(question_item) is distinct from 'object'
      or jsonb_typeof(question_item -> 'prompt') is distinct from 'string'
      or jsonb_typeof(question_item -> 'options') is distinct from 'array' then
      raise exception 'Cada pregunta debe incluir un enunciado y una lista de opciones';
    end if;
    prompt_text := btrim(question_item ->> 'prompt');
    if prompt_text = '' or length(prompt_text) > 1000 then
      raise exception 'El enunciado de cada pregunta debe tener entre 1 y 1000 caracteres';
    end if;
    if jsonb_array_length(question_item -> 'options') < 2
      or jsonb_array_length(question_item -> 'options') > 4 then
      raise exception 'Cada pregunta debe tener entre 2 y 4 opciones';
    end if;

    options_json := '[]'::jsonb;
    for option_item in
      select value from jsonb_array_elements(question_item -> 'options') as option(value)
    loop
      if jsonb_typeof(option_item) is distinct from 'string' then
        raise exception 'Las opciones deben ser texto';
      end if;
      option_text := btrim(option_item #>> '{}');
      if option_text = '' or length(option_text) > 500 then
        raise exception 'Cada opción debe tener entre 1 y 500 caracteres';
      end if;
      options_json := options_json || jsonb_build_array(option_text);
    end loop;

    if coalesce(question_item ->> 'correctOption', '') !~ '^[0-3]$' then
      raise exception 'Selecciona una respuesta correcta válida para cada pregunta';
    end if;
    answer_index := (question_item ->> 'correctOption')::integer;
    if answer_index >= jsonb_array_length(options_json) then
      raise exception 'La respuesta correcta no coincide con las opciones de la pregunta';
    end if;
    explanation_text := btrim(coalesce(question_item ->> 'explanation', ''));
    if length(explanation_text) > 1000 then
      raise exception 'La explicación no puede superar 1000 caracteres';
    end if;

    public_questions := public_questions || jsonb_build_array(jsonb_build_object(
      'prompt', prompt_text,
      'options', options_json
    ));
    private_answers := private_answers || jsonb_build_array(jsonb_build_object(
      'correctOption', answer_index,
      'explanation', explanation_text
    ));
  end loop;

  if current_questions is distinct from public_questions or current_answers is distinct from private_answers then
    update public.guides
    set quiz_questions = public_questions, updated_at = now()
    where id = target_guide_id;

    if jsonb_array_length(private_answers) = 0 then
      delete from public.guide_quiz_keys where guide_id = target_guide_id;
    else
      insert into public.guide_quiz_keys (guide_id, answers, updated_at)
      values (target_guide_id, private_answers, now())
      on conflict (guide_id) do update
      set answers = excluded.answers, updated_at = excluded.updated_at;
    end if;

    delete from public.guide_quiz_results where guide_id = target_guide_id;
    update public.progress
    set completed = false, updated_at = now()
    where slide_id = target_guide_id and completed;
  end if;
end $$;

create or replace function public.submit_guide_quiz(target_guide_id text, selected_options jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  guide_row public.guides%rowtype;
  private_answers jsonb;
  answer_item jsonb;
  selected_item jsonb;
  feedback jsonb := '[]'::jsonb;
  question_count integer;
  question_index integer;
  selected_index integer;
  expected_index integer;
  correct_count integer := 0;
  recorded_percent real;
  already_passed boolean := false;
  did_pass boolean;
begin
  if auth.uid() is null or public.current_user_role() is null then
    raise exception 'Debes iniciar sesión para responder la comprobación';
  end if;

  select * into guide_row
  from public.guides
  where id = target_guide_id and is_published
  for share;
  if not found then
    raise exception 'La guía no está disponible';
  end if;

  if not public.is_admin() and (
    not (
      guide_row.visible_to_roles @> array[public.current_user_role()]
      or (
        public.current_user_role() = 'coordinador'
        and guide_row.visible_to_roles @> array['aplicador']
      )
    )
    or not public.has_program_access(guide_row.program_id)
    or (
      cardinality(guide_row.visible_to_teams) > 0
      and not exists (
        select 1 from unnest(guide_row.visible_to_teams) as visible_team(team_id)
        where public.is_team_member(visible_team.team_id)
      )
    )
  ) then
    raise exception 'No tienes permiso para responder esta comprobación';
  end if;

  question_count := jsonb_array_length(guide_row.quiz_questions);
  if question_count = 0 then
    raise exception 'Esta guía no tiene una comprobación configurada';
  end if;
  if selected_options is null or jsonb_typeof(selected_options) is distinct from 'array' then
    raise exception 'Debes responder todas las preguntas';
  end if;
  if jsonb_array_length(selected_options) <> question_count then
    raise exception 'Debes responder todas las preguntas';
  end if;

  select percent into recorded_percent
  from public.progress
  where user_id = auth.uid() and slide_id = target_guide_id;
  if not found or recorded_percent < 90 then
    raise exception 'Debes ver al menos el 90 por ciento del video antes de responder';
  end if;

  if not public.is_admin() and exists (
    select 1
    from public.guides previous_guide
    where previous_guide.program_id = guide_row.program_id
      and previous_guide.is_published
      and (
        previous_guide.visible_to_roles @> array[public.current_user_role()]
        or (
          public.current_user_role() = 'coordinador'
          and previous_guide.visible_to_roles @> array['aplicador']
        )
      )
      and (
        cardinality(previous_guide.visible_to_teams) = 0
        or exists (
          select 1
          from unnest(previous_guide.visible_to_teams) as visible_team(team_id)
          where public.is_team_member(visible_team.team_id)
        )
      )
      and previous_guide.sort_order < guide_row.sort_order
      and not exists (
        select 1 from public.progress previous_progress
        where previous_progress.user_id = auth.uid()
          and previous_progress.slide_id = previous_guide.id
          and previous_progress.completed
      )
  ) then
    raise exception 'Completa las guías anteriores para responder esta comprobación';
  end if;

  select answers into private_answers
  from public.guide_quiz_keys
  where guide_id = target_guide_id;
  if private_answers is null or jsonb_array_length(private_answers) <> question_count then
    raise exception 'La clave de respuestas de esta guía no está configurada correctamente';
  end if;

  for question_index in 0..question_count - 1 loop
    selected_item := selected_options -> question_index;
    if jsonb_typeof(selected_item) is distinct from 'number'
      or coalesce(selected_item #>> '{}', '') !~ '^[0-3]$' then
      raise exception 'Una de las respuestas seleccionadas no es válida';
    end if;
    selected_index := (selected_item #>> '{}')::integer;
    answer_item := private_answers -> question_index;
    expected_index := (answer_item ->> 'correctOption')::integer;
    if selected_index >= jsonb_array_length(guide_row.quiz_questions -> question_index -> 'options') then
      raise exception 'Una de las respuestas seleccionadas no existe';
    end if;
    if selected_index = expected_index then
      correct_count := correct_count + 1;
    end if;
    feedback := feedback || jsonb_build_array(jsonb_build_object(
      'correct', selected_index = expected_index,
      'explanation', coalesce(answer_item ->> 'explanation', '')
    ));
  end loop;

  select passed into already_passed
  from public.guide_quiz_results
  where guide_id = target_guide_id and user_id = auth.uid();
  already_passed := coalesce(already_passed, false);
  did_pass := already_passed or correct_count >= 1;

  insert into public.guide_quiz_results (
    guide_id, user_id, attempts, best_correct_count, passed, last_attempt_at, completed_at
  ) values (
    target_guide_id,
    auth.uid(),
    1,
    correct_count,
    did_pass,
    now(),
    case when did_pass then now() else null end
  )
  on conflict (guide_id, user_id) do update
  set attempts = public.guide_quiz_results.attempts + 1,
      best_correct_count = greatest(public.guide_quiz_results.best_correct_count, excluded.best_correct_count),
      passed = public.guide_quiz_results.passed or excluded.passed,
      last_attempt_at = excluded.last_attempt_at,
      completed_at = coalesce(public.guide_quiz_results.completed_at, excluded.completed_at);

  update public.progress
  set completed = did_pass, updated_at = now()
  where user_id = auth.uid() and slide_id = target_guide_id;

  return jsonb_build_object(
    'passed', did_pass,
    'correct_count', correct_count,
    'total', question_count,
    'feedback', feedback
  );
end $$;

revoke all on function public.admin_save_guide_quiz(text, jsonb) from public, anon;
grant execute on function public.admin_save_guide_quiz(text, jsonb) to authenticated;
revoke all on function public.submit_guide_quiz(text, jsonb) from public, anon;
grant execute on function public.submit_guide_quiz(text, jsonb) to authenticated;

drop policy if exists "visits_ins" on public.visits;
create policy "visits_ins" on public.visits for insert to authenticated
with check (user_id = auth.uid() and public.current_user_role() is not null);
drop policy if exists "visits_upd" on public.visits;
create policy "visits_upd" on public.visits for update to authenticated
using (user_id = auth.uid() and public.current_user_role() is not null)
with check (user_id = auth.uid() and public.current_user_role() is not null);
drop policy if exists "visits_sel" on public.visits;
create policy "visits_sel" on public.visits for select to authenticated using (
  public.can_view_user_activity(user_id)
);

drop policy if exists "audit_events_scoped_read" on public.audit_events;
create policy "audit_events_scoped_read" on public.audit_events for select to authenticated using (
  public.can_view_user_activity(user_id)
);

drop policy if exists "progress_ins" on public.progress;
create policy "progress_ins" on public.progress for insert to authenticated
with check (user_id = auth.uid() and public.has_program_access(program_id));
drop policy if exists "progress_upd" on public.progress;
create policy "progress_upd" on public.progress for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid() and public.has_program_access(program_id));
drop policy if exists "progress_sel" on public.progress;
create policy "progress_sel" on public.progress for select to authenticated
using (public.can_view_progress(user_id, program_id));
grant select, insert, update on public.progress to authenticated;
revoke all on public.progress from anon;
grant select, insert, update on public.visits to authenticated;
revoke all on public.visits from anon;
grant select on public.audit_events to authenticated;
revoke all on public.audit_events from public, anon;

-- SEGURIDAD DE REGISTRO: restringido a los dominios autorizados.
-- No se crean administradores automáticamente ni se incluyen correos personales fijos.
create or replace function public.only_corp_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(split_part(coalesce(new.email, ''), '@', 2)) not in (
      'cpdcaldas.org',
      'fundacionluker.org.co',
      'funluker.org',
      'funluker.org.co',
      'gmail.com'
    )
    or coalesce(new.email, '') !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'Usa un correo de @cpdcaldas.org, @fundacionluker.org.co, @funluker.org, @funluker.org.co o @gmail.com';
  end if;
  return new;
end $$;
drop trigger if exists corp_only on auth.users;
create trigger corp_only before insert or update on auth.users
for each row execute function public.only_corp_email();

-- Los usuarios nuevos empiezan como aplicadores. El rol nunca se toma del metadata del navegador.
create or replace function public.create_user_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'aplicador'
  )
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists create_profile_after_auth_user on auth.users;
create trigger create_profile_after_auth_user
after insert on auth.users for each row execute function public.create_user_profile();

-- Compatibilidad: conserva como administradores las cuentas asignadas en instalaciones anteriores.
insert into public.profiles (user_id, role)
select user_id, 'admin' from public.admins
on conflict (user_id) do update set role = 'admin';

-- ALTA DE ADMINISTRADORES: crea primero cada usuario en Supabase Auth.
-- Después agrega su UUID real en public.admins desde SQL Editor, por ejemplo:
-- insert into public.admins (user_id) values ('UUID-REAL-DEL-USUARIO');
-- Nunca habilites permisos de administrador basándote únicamente en el correo del cliente.

notify pgrst, 'reload schema';
