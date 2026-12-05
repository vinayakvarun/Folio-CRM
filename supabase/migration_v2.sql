-- =============================================================================
-- Folio CRM v2 Incremental Migration
-- Adds: Company Name settings, Admin Client-Team Assignments, & Reminders
-- Run in Supabase Dashboard -> SQL Editor -> New Query
-- =============================================================================

create table if not exists public.workspace_settings (
  id text primary key default 'default',
  company_name text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.workspace_settings (id, company_name)
values ('default', '')
on conflict (id) do nothing;

create table if not exists public.client_assignments (
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (client_id, user_id)
);

create index if not exists idx_client_assignments_user_id
  on public.client_assignments (user_id);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  note text not null default '',
  remind_at timestamptz not null,
  completed boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reminders_client_id on public.reminders (client_id);
create index if not exists idx_reminders_remind_at on public.reminders (remind_at asc);

drop trigger if exists trg_reminders_updated_at on public.reminders;
create trigger trg_reminders_updated_at
  before update on public.reminders
  for each row execute function public.set_updated_at();

alter table public.workspace_settings enable row level security;
alter table public.client_assignments enable row level security;
alter table public.reminders enable row level security;

drop policy if exists "Authenticated users can read workspace settings" on public.workspace_settings;
create policy "Authenticated users can read workspace settings"
  on public.workspace_settings for select to authenticated using (true);

drop policy if exists "Authenticated users can upsert workspace settings" on public.workspace_settings;
create policy "Authenticated users can upsert workspace settings"
  on public.workspace_settings for insert to authenticated with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update workspace settings" on public.workspace_settings;
create policy "Authenticated users can update workspace settings"
  on public.workspace_settings for update to authenticated using (true) with check (auth.uid() is not null);

drop policy if exists "Authenticated users can view client assignments" on public.client_assignments;
create policy "Authenticated users can view client assignments"
  on public.client_assignments for select to authenticated using (true);

drop policy if exists "Only admins can assign team members to clients" on public.client_assignments;
create policy "Only admins can assign team members to clients"
  on public.client_assignments for insert to authenticated with check (public.is_admin());

drop policy if exists "Only admins can remove team members from clients" on public.client_assignments;
create policy "Only admins can remove team members from clients"
  on public.client_assignments for delete to authenticated using (public.is_admin());

drop policy if exists "Authenticated users can read reminders" on public.reminders;
create policy "Authenticated users can read reminders"
  on public.reminders for select to authenticated using (true);

drop policy if exists "Authenticated users can create reminders" on public.reminders;
create policy "Authenticated users can create reminders"
  on public.reminders for insert to authenticated with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update reminders" on public.reminders;
create policy "Authenticated users can update reminders"
  on public.reminders for update to authenticated using (true) with check (auth.uid() is not null);

drop policy if exists "Authenticated users can delete reminders" on public.reminders;
create policy "Authenticated users can delete reminders"
  on public.reminders for delete to authenticated using (auth.uid() is not null);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workspace_settings'
  ) then
    alter publication supabase_realtime add table public.workspace_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'client_assignments'
  ) then
    alter publication supabase_realtime add table public.client_assignments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reminders'
  ) then
    alter publication supabase_realtime add table public.reminders;
  end if;
end;
$$;
