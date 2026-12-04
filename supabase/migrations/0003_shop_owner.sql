-- 0003: the shop owner signs in with the same emailed link as customers, and that sign-in is what
-- the dashboard uses to read and update orders, quotes and reviews. No secret key on Brea's computer.
--
-- Owners are listed by email. A signed-in user counts as an owner only when their email is on the list
-- and confirmed (a sign-in link confirms it). Customers are unaffected: their own-row rules stay.

create table if not exists public.shop_owners (
  email citext primary key,
  added_at timestamptz not null default now()
);
alter table public.shop_owners enable row level security;
-- No policies: nobody reads or edits this list through the API. Change it in the SQL editor.

insert into public.shop_owners (email) values ('seawolfcove@gmail.com') on conflict do nothing;

create or replace function public.is_shop_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.users u
    join public.shop_owners o on o.email = u.email::citext
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  )
$$;
revoke all on function public.is_shop_owner() from public, anon;
grant execute on function public.is_shop_owner() to authenticated;

-- What the dashboard reads.
create policy "owner reads orders" on public.orders for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads order items" on public.order_items for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads order events" on public.order_events for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads quotes" on public.quotes for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads quote files" on public.quote_files for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads quote messages" on public.quote_messages for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads reviews" on public.reviews for select to authenticated using ((select public.is_shop_owner()));
create policy "owner reads customers" on public.customers for select to authenticated using ((select public.is_shop_owner()));

-- What the dashboard writes: order progress, quote prices and replies, review decisions.
create policy "owner updates orders" on public.orders for update to authenticated
  using ((select public.is_shop_owner())) with check ((select public.is_shop_owner()));
create policy "owner adds order events" on public.order_events for insert to authenticated
  with check ((select public.is_shop_owner()));
create policy "owner updates quotes" on public.quotes for update to authenticated
  using ((select public.is_shop_owner())) with check ((select public.is_shop_owner()));
create policy "owner adds quote messages" on public.quote_messages for insert to authenticated
  with check ((select public.is_shop_owner()));
create policy "owner updates reviews" on public.reviews for update to authenticated
  using ((select public.is_shop_owner())) with check ((select public.is_shop_owner()));

grant update on public.orders, public.quotes, public.reviews to authenticated;
grant insert on public.order_events, public.quote_messages to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- customers keeps its column grant from 0002 (no private notes column), even for the owner.

-- Uploaded quote files: the owner can make short-lived download links.
create policy "owner reads quote files bucket" on storage.objects for select to authenticated
  using (bucket_id = 'quote-files' and (select public.is_shop_owner()));
