-- Customer accounts (email sign-in link via Supabase Auth).
-- 1. When someone confirms their email, attach them to the customer record with the same
--    email, so quotes and orders they made before signing in show up in their account.
-- 2. Customers can read their own row, but never the owner's private notes.

create or replace function public.link_customer_to_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null or new.email is null then
    return new;
  end if;
  update public.customers set user_id = new.id
   where lower(email::text) = lower(new.email) and user_id is null;
  if not found and not exists (select 1 from public.customers where user_id = new.id) then
    insert into public.customers (email, user_id) values (lower(new.email), new.id)
    on conflict (email) do nothing;
  end if;
  return new;
end $$;
revoke all on function public.link_customer_to_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.link_customer_to_user();

-- customers: column-level read for signed-in customers (no "notes")
revoke select on public.customers from authenticated;
grant select (id, email, name, phone, marketing_ok, created_at) on public.customers to authenticated;
