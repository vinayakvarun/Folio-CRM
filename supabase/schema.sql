-- =============================================================================
-- Folio CRM & Knowledgebase — Open-Source PostgreSQL Schema for Supabase
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Team Profiles (linked 1:1 with Supabase Auth users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper functions (SECURITY DEFINER avoids recursive RLS lookups on profiles)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Automatically provision a 'member' profile whenever a user signs up.
-- Role is intentionally hardcoded to 'member' to prevent client privilege escalation.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1),
    'Team Member'
  );

  insert into public.profiles (id, full_name, email, role)
  values (new.id, derived_name, coalesce(new.email, ''), 'member')
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when nullif(trim(public.profiles.full_name), '') is null
            then excluded.full_name
          else public.profiles.full_name
        end,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. Clients Table
-- -----------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  status text not null default 'Active' check (status in ('Active', 'Onboarding', 'Archived')),
  industry text not null default '',
  contact_name text not null default '',
  contact_email text not null default '',
  tags text[] not null default '{}',
  -- Timestamped client notes array: [{ id, body, createdAt, updatedAt, authorName? }]
  notes jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clients_status on public.clients (status);
create index if not exists idx_clients_updated_at on public.clients (updated_at desc);

-- -----------------------------------------------------------------------------
-- 3. Documents Table with Full-Text Search (tsvector + GIN index)
-- -----------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  category text not null default 'General' check (
    category in ('Proposal', 'Brief', 'Contract', 'SOP', 'Meeting Notes', 'General')
  ),
  status text not null default 'Draft' check (status in ('Draft', 'In Review', 'Final')),
  summary text not null default '',
  content text not null default '',
  tags text[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector
);

create index if not exists idx_documents_client_id on public.documents (client_id);
create index if not exists idx_documents_updated_at on public.documents (updated_at desc);
create index if not exists idx_documents_search_vector on public.documents using gin (search_vector);

-- Maintain search_vector cleanly on insert/update (strips HTML tags from rich content)
create or replace function public.update_document_search_vector()
returns trigger
language plpgsql
as $$
declare
  plain_body text;
  joined_tags text;
begin
  plain_body := regexp_replace(coalesce(new.content, ''), '<[^>]+>', ' ', 'g');
  joined_tags := array_to_string(coalesce(new.tags, '{}'::text[]), ' ');

  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('english', joined_tags), 'B') ||
    setweight(to_tsvector('english', coalesce(new.summary, '')), 'B') ||
    setweight(to_tsvector('english', plain_body), 'C');

  return new;
end;
$$;

drop trigger if exists trg_documents_search_vector on public.documents;
create trigger trg_documents_search_vector
  before insert or update of title, summary, content, tags
  on public.documents
  for each row execute function public.update_document_search_vector();

-- Keep updated_at timestamps accurate
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS) Policies
--    - All authenticated team members (~30 users) can read, create, and edit
--    - Only users with role = 'admin' can permanently delete clients
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.documents enable row level security;

-- Profiles policies
drop policy if exists "Authenticated users can view team profiles" on public.profiles;
create policy "Authenticated users can view team profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can update own full name without changing role" on public.profiles;
create policy "Users can update own full name without changing role"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = public.current_user_role()
  );

-- Clients policies
drop policy if exists "Authenticated users can read clients" on public.clients;
create policy "Authenticated users can read clients"
  on public.clients for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can create clients" on public.clients;
create policy "Authenticated users can create clients"
  on public.clients for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update clients" on public.clients;
create policy "Authenticated users can update clients"
  on public.clients for update
  to authenticated
  using (true)
  with check (auth.uid() is not null);

drop policy if exists "Only admins can delete clients" on public.clients;
create policy "Only admins can delete clients"
  on public.clients for delete
  to authenticated
  using (public.is_admin());

-- Documents policies
drop policy if exists "Authenticated users can read documents" on public.documents;
create policy "Authenticated users can read documents"
  on public.documents for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can create documents" on public.documents;
create policy "Authenticated users can create documents"
  on public.documents for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update documents" on public.documents;
create policy "Authenticated users can update documents"
  on public.documents for update
  to authenticated
  using (true)
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can delete documents" on public.documents;
create policy "Authenticated users can delete documents"
  on public.documents for delete
  to authenticated
  using (auth.uid() is not null);

-- -----------------------------------------------------------------------------
-- 5. Supabase Storage Bucket ('doc-images') & RLS Policies
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'doc-images',
  'doc-images',
  true,
  15728640,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Authenticated users can view doc images" on storage.objects;
create policy "Authenticated users can view doc images"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'doc-images');

-- Note: Because the bucket is marked public = true, direct image URLs resolve
-- without granting anon SELECT (which would allow unauthenticated bucket listing).

drop policy if exists "Authenticated users can upload doc images" on storage.objects;
create policy "Authenticated users can upload doc images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'doc-images' and auth.uid() is not null);

drop policy if exists "Authenticated users can delete doc images" on storage.objects;
create policy "Authenticated users can delete doc images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'doc-images' and auth.uid() is not null);

-- -----------------------------------------------------------------------------
-- 6. Supabase Realtime Publication
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'clients'
  ) then
    alter publication supabase_realtime add table public.clients;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'documents'
  ) then
    alter publication supabase_realtime add table public.documents;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Workspace Settings (Company Name Branding), Client-Team Assignments,
--    and Client Reminders (with Admin-gated assignment policies)
-- -----------------------------------------------------------------------------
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

-- Workspace Settings policies
drop policy if exists "Authenticated users can read workspace settings" on public.workspace_settings;
create policy "Authenticated users can read workspace settings"
  on public.workspace_settings for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can upsert workspace settings" on public.workspace_settings;
create policy "Authenticated users can upsert workspace settings"
  on public.workspace_settings for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update workspace settings" on public.workspace_settings;
create policy "Authenticated users can update workspace settings"
  on public.workspace_settings for update
  to authenticated
  using (true)
  with check (auth.uid() is not null);

-- Client Assignments policies (viewable by all, modifiable ONLY by admins)
drop policy if exists "Authenticated users can view client assignments" on public.client_assignments;
create policy "Authenticated users can view client assignments"
  on public.client_assignments for select
  to authenticated
  using (true);

drop policy if exists "Only admins can assign team members to clients" on public.client_assignments;
create policy "Only admins can assign team members to clients"
  on public.client_assignments for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Only admins can remove team members from clients" on public.client_assignments;
create policy "Only admins can remove team members from clients"
  on public.client_assignments for delete
  to authenticated
  using (public.is_admin());

-- Reminders policies (any authenticated user can create, update, and delete reminders)
drop policy if exists "Authenticated users can read reminders" on public.reminders;
create policy "Authenticated users can read reminders"
  on public.reminders for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can create reminders" on public.reminders;
create policy "Authenticated users can create reminders"
  on public.reminders for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can update reminders" on public.reminders;
create policy "Authenticated users can update reminders"
  on public.reminders for update
  to authenticated
  using (true)
  with check (auth.uid() is not null);

drop policy if exists "Authenticated users can delete reminders" on public.reminders;
create policy "Authenticated users can delete reminders"
  on public.reminders for delete
  to authenticated
  using (auth.uid() is not null);

-- Add new tables to Supabase Realtime publication
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'workspace_settings'
  ) then
    alter publication supabase_realtime add table public.workspace_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'client_assignments'
  ) then
    alter publication supabase_realtime add table public.client_assignments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'reminders'
  ) then
    alter publication supabase_realtime add table public.reminders;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Promote Your First Admin User (run after signing up your first account):
--    update public.profiles set role = 'admin' where email = 'you@company.com';
-- -----------------------------------------------------------------------------

