-- Evergrove: private festive trees, guest gifts, owner-only memories, optional push.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  invite_code text not null unique,
  reveal_at timestamptz not null,
  theme text not null default 'evergreen' check (theme in ('evergreen','candy','starlight')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  grove_id uuid not null references public.groves(id) on delete cascade,
  sender_name text not null default 'A friend' check (char_length(sender_name) between 1 and 32),
  message text not null check (char_length(message) between 1 and 500),
  emoji text not null default '🎁' check (char_length(emoji) between 1 and 12),
  created_at timestamptz not null default now()
);
create index if not exists gifts_grove_created_idx on public.gifts(grove_id,created_at desc);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  grove_id uuid not null references public.groves(id) on delete cascade,
  object_path text not null,
  caption text not null default '' check (char_length(caption) <= 80),
  created_at timestamptz not null default now(),
  unique(object_path)
);

create table if not exists public.push_delivery_events (
  gift_id uuid primary key references public.gifts(id) on delete cascade,
  delivered_at timestamptz not null default now()
);
alter table public.push_delivery_events enable row level security;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.groves enable row level security;
alter table public.gifts enable row level security;
alter table public.gallery_items enable row level security;
alter table public.push_subscriptions enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select, update on public.groves to authenticated;
grant select on public.gifts to authenticated;
grant select, insert, delete on public.gallery_items to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all privileges on public.push_delivery_events to service_role;

create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "groves_select_own" on public.groves for select to authenticated using (owner_id = auth.uid());
create policy "groves_update_own" on public.groves for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Gift text is invisible to the owner until the selected reveal date.
create policy "gifts_owner_after_reveal" on public.gifts for select to authenticated using (
  exists (select 1 from public.groves g where g.id = gifts.grove_id and g.owner_id = auth.uid() and now() >= g.reveal_at)
);
-- Inserts are intentionally only available through add_guest_gift().

create policy "gallery_owner_select" on public.gallery_items for select to authenticated using (
  exists (select 1 from public.groves g where g.id = gallery_items.grove_id and g.owner_id = auth.uid())
);
create policy "gallery_owner_insert" on public.gallery_items for insert to authenticated with check (
  exists (select 1 from public.groves g where g.id = gallery_items.grove_id and g.owner_id = auth.uid())
);
create policy "gallery_owner_delete" on public.gallery_items for delete to authenticated using (
  exists (select 1 from public.groves g where g.id = gallery_items.grove_id and g.owner_id = auth.uid())
);

create policy "push_owner_select" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push_owner_insert" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "push_owner_update" on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push_owner_delete" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Private media buckets. Object paths start with the authenticated user's UUID.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values
 ('grove-avatars','grove-avatars',false,5242880,array['image/webp','image/jpeg','image/png']),
 ('grove-gallery','grove-gallery',false,8388608,array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public=false;

create policy "avatar_owner_read" on storage.objects for select to authenticated using (
  bucket_id='grove-avatars' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "avatar_owner_insert" on storage.objects for insert to authenticated with check (
  bucket_id='grove-avatars' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "avatar_owner_update" on storage.objects for update to authenticated using (
  bucket_id='grove-avatars' and (storage.foldername(name))[1]=auth.uid()::text
) with check (bucket_id='grove-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "gallery_object_owner_read" on storage.objects for select to authenticated using (
  bucket_id='grove-gallery' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "gallery_object_owner_insert" on storage.objects for insert to authenticated with check (
  bucket_id='grove-gallery' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "gallery_object_owner_delete" on storage.objects for delete to authenticated using (
  bucket_id='grove-gallery' and (storage.foldername(name))[1]=auth.uid()::text
);

create or replace function public.create_grove(p_title text,p_reveal_at timestamptz,p_theme text default 'evergreen')
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_code text; v_theme text;
begin
  if auth.uid() is null then raise exception 'Sign in to create a grove.'; end if;
  if char_length(trim(p_title)) not between 1 and 40 then raise exception 'Grove name must be 1–40 characters.'; end if;
  if p_reveal_at < now() - interval '1 day' then raise exception 'Choose a future reveal day.'; end if;
  v_theme := case when p_theme in ('evergreen','candy','starlight') then p_theme else 'evergreen' end;
  loop
    v_code := upper(substr(encode(gen_random_bytes(8),'hex'),1,10));
    exit when not exists(select 1 from public.groves where invite_code=v_code);
  end loop;
  insert into public.groves(owner_id,title,invite_code,reveal_at,theme)
  values(auth.uid(),trim(p_title),v_code,p_reveal_at,v_theme)
  returning id into v_id;
  return jsonb_build_object('id',v_id,'invite_code',v_code,'title',trim(p_title),'reveal_at',p_reveal_at,'theme',v_theme);
end; $$;

create or replace function public.get_public_grove(p_invite_code text)
returns table(id uuid,title text,reveal_at timestamptz,theme text)
language sql security definer set search_path=public as $$
  select g.id,g.title,g.reveal_at,g.theme from public.groves g
  where g.invite_code=upper(trim(p_invite_code)) limit 1;
$$;

create or replace function public.add_guest_gift(p_invite_code text,p_sender_name text,p_message text,p_emoji text default '🎁')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_grove uuid; v_gift uuid; v_name text; v_msg text; v_emoji text;
begin
  v_name := coalesce(nullif(trim(p_sender_name),''),'A friend');
  v_msg := trim(coalesce(p_message,''));
  v_emoji := coalesce(nullif(p_emoji,''),'🎁');
  if char_length(v_name)>32 then raise exception 'Name is too long.'; end if;
  if char_length(v_msg) not between 1 and 500 then raise exception 'Message must be 1–500 characters.'; end if;
  if char_length(v_emoji)>12 then v_emoji := '🎁'; end if;
  select id into v_grove from public.groves where invite_code=upper(trim(p_invite_code)) limit 1;
  if v_grove is null then raise exception 'That invite code was not found.'; end if;
  if (select count(*) from public.gifts where grove_id=v_grove and created_at > now()-interval '10 minutes') >= 20 then
    raise exception 'This grove has received lots of gifts just now. Please try again later.';
  end if;
  insert into public.gifts(grove_id,sender_name,message,emoji) values(v_grove,v_name,v_msg,v_emoji) returning id into v_gift;
  return v_gift;
end; $$;

create or replace function public.get_gift_count(p_grove_id uuid)
returns bigint language sql security definer set search_path=public as $$
  select count(*) from public.gifts gi join public.groves g on g.id=gi.grove_id
  where gi.grove_id=p_grove_id and g.owner_id=auth.uid();
$$;

create or replace function public.get_my_grove()
returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('id',g.id,'title',g.title,'invite_code',g.invite_code,'reveal_at',g.reveal_at,'theme',g.theme,
    'owner_name',p.display_name,'avatar_path',p.avatar_path)
  from public.groves g left join public.profiles p on p.id=g.owner_id
  where g.owner_id=auth.uid() limit 1;
$$;

revoke all on function public.create_grove(text,timestamptz,text) from public;
grant execute on function public.create_grove(text,timestamptz,text) to authenticated;
revoke all on function public.get_public_grove(text) from public;
grant execute on function public.get_public_grove(text) to anon,authenticated;
revoke all on function public.add_guest_gift(text,text,text,text) from public;
grant execute on function public.add_guest_gift(text,text,text,text) to anon,authenticated;
revoke all on function public.get_gift_count(uuid) from public;
grant execute on function public.get_gift_count(uuid) to authenticated;
revoke all on function public.get_my_grove() from public;
grant execute on function public.get_my_grove() to authenticated;
