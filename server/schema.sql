-- Yüz: one append-only event log per user. Paste once into Supabase > SQL Editor > Run.
create table if not exists public.events (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id      uuid not null,
  seq     bigint generated always as identity,
  ts      bigint not null,
  kind    text not null check (length(kind) <= 20),
  data    jsonb not null check (pg_column_size(data) < 20000),
  primary key (user_id, id)
);
create index if not exists events_user_seq on public.events (user_id, seq);
alter table public.events enable row level security;

drop policy if exists "own rows: read"   on public.events;
drop policy if exists "own rows: add"    on public.events;
drop policy if exists "own rows: remove" on public.events;
create policy "own rows: read"   on public.events for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: add"    on public.events for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own rows: remove" on public.events for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.events from anon, authenticated;
grant select, insert, delete on public.events to authenticated;

-- Sign-up needs an invite code, so strangers who find the address cannot open accounts.
create schema if not exists private;
revoke all on schema private from public;
create table if not exists private.invite (code text primary key);
alter table private.invite enable row level security;
create or replace function private.check_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.invite where code = lower(trim(new.raw_user_meta_data->>'invite'))) then
    raise exception 'invalid invite code';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
drop trigger if exists check_invite on auth.users;
create trigger check_invite before insert on auth.users for each row execute function private.check_invite();
-- Then choose your own code (lower case):  insert into private.invite values ('...');
