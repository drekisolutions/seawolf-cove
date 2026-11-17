-- Seawolf Cove: shared database for the website and the dashboard.
-- Flow from the client brief: request -> quote -> customer approval -> order -> production -> shipping -> updates.
-- Quotes never confirm themselves; only the owner sets a price and only the customer approves it.
--
-- Access model
--   * Every table has row level security on.
--   * The website's server functions and the dashboard use the secret (service role) key: full access.
--   * A signed-in customer (Supabase Auth, email sign-in link) can READ only their own records.
--   * Anyone can read approved product reviews. Nothing else is public.

create extension if not exists citext;

-- ---------- helpers ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create sequence if not exists public.quote_number_seq start 1001;
create sequence if not exists public.order_number_seq start 1001;

-- ---------- customers ----------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email citext not null unique,
  name text,
  phone text,
  notes text,                       -- owner's private notes
  marketing_ok boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_touch before update on public.customers for each row execute function public.touch_updated_at();

-- ---------- quotes (custom requests) ----------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('Q-' || nextval('public.quote_number_seq')),
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null default 'new'
    check (status in ('new','reviewing','needs_info','quoted','approved','declined','expired','converted','cancelled')),
  project_type text not null,
  idea text not null,
  have text[] not null default '{}',     -- what the customer can send: photos, sketch, STL ...
  measurements text,
  quantity int not null default 1 check (quantity between 1 and 10000),
  material text,
  color text,
  needed_by date,
  -- the owner's quote
  quoted_cents int check (quoted_cents >= 0),
  shipping_cents int check (shipping_cents >= 0),
  quote_message text,
  lead_time text,
  quoted_at timestamptz,
  expires_at timestamptz,
  -- the customer's answer
  approval_token text unique default encode(extensions.gen_random_bytes(24), 'hex'),
  approved_at timestamptz,
  declined_at timestamptz,
  order_id uuid,                          -- set when the approved quote becomes an order
  source text not null default 'website',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_customer_idx on public.quotes(customer_id);
create index quotes_status_idx on public.quotes(status);
create trigger quotes_touch before update on public.quotes for each row execute function public.touch_updated_at();

create table public.quote_files (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  path text not null unique,              -- object path in the private quote-files bucket
  name text not null,
  mime text,
  size_bytes bigint,
  kind text not null default 'other' check (kind in ('photo','sketch','model','document','other')),
  created_at timestamptz not null default now()
);
create index quote_files_quote_idx on public.quote_files(quote_id);

-- conversation on a quote (owner questions, customer replies)
create table public.quote_messages (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  author text not null check (author in ('owner','customer','system')),
  body text not null,
  emailed boolean not null default false,
  created_at timestamptz not null default now()
);
create index quote_messages_quote_idx on public.quote_messages(quote_id);

-- ---------- orders ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('SWC-' || nextval('public.order_number_seq')),
  customer_id uuid references public.customers(id) on delete restrict,
  quote_id uuid references public.quotes(id) on delete set null,
  source text not null default 'website' check (source in ('website','quote','facebook','in_person','other')),
  status text not null default 'paid'
    check (status in ('pending','paid','in_production','printed','packed','shipped','delivered','cancelled','refunded')),
  stripe_session_id text unique,
  stripe_payment_intent text,
  currency text not null default 'usd',
  subtotal_cents int not null default 0,
  shipping_cents int not null default 0,
  tax_cents int not null default 0,
  discount_cents int not null default 0,
  total_cents int not null default 0,
  discount_code text,
  ship_name text,
  ship_address jsonb,
  carrier text,
  tracking_number text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_customer_idx on public.orders(customer_id);
create index orders_status_idx on public.orders(status);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
alter table public.quotes add constraint quotes_order_fk foreign key (order_id) references public.orders(id) on delete set null;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_slug text,                      -- matches data/products.json; null for custom work
  name text not null,
  options jsonb not null default '{}',
  qty int not null check (qty > 0),
  unit_cents int not null check (unit_cents >= 0),
  line_cents int not null check (line_cents >= 0)
);
create index order_items_order_idx on public.order_items(order_id);

-- status timeline shown to the customer and in the dashboard
create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  message text,
  customer_visible boolean not null default true,
  emailed boolean not null default false,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events(order_id);

-- ---------- reviews ----------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_slug text,                      -- null = a shop review
  order_id uuid references public.orders(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  name text not null,
  rating int not null check (rating between 1 and 5),
  title text,
  body text not null,
  status text not null default 'pending' check (status in ('pending','approved','hidden')),
  owner_reply text,
  created_at timestamptz not null default now()
);
create index reviews_product_idx on public.reviews(product_slug) where status = 'approved';

-- ---------- Stripe webhook idempotency ----------
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table public.customers enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_files enable row level security;
alter table public.quote_messages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.reviews enable row level security;
alter table public.stripe_events enable row level security;

-- the customer row(s) belonging to the signed-in user
create or replace function public.my_customer_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.customers where user_id = (select auth.uid())
$$;
revoke all on function public.my_customer_ids() from public, anon;
grant execute on function public.my_customer_ids() to authenticated;

create policy "own customer row" on public.customers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own quotes" on public.quotes for select to authenticated
  using (customer_id in (select public.my_customer_ids()));
create policy "own quote files" on public.quote_files for select to authenticated
  using (quote_id in (select id from public.quotes where customer_id in (select public.my_customer_ids())));
create policy "own quote messages" on public.quote_messages for select to authenticated
  using (quote_id in (select id from public.quotes where customer_id in (select public.my_customer_ids())));
create policy "own orders" on public.orders for select to authenticated
  using (customer_id in (select public.my_customer_ids()));
create policy "own order items" on public.order_items for select to authenticated
  using (order_id in (select id from public.orders where customer_id in (select public.my_customer_ids())));
create policy "own visible order events" on public.order_events for select to authenticated
  using (customer_visible and order_id in (select id from public.orders where customer_id in (select public.my_customer_ids())));
create policy "approved reviews are public" on public.reviews for select to anon, authenticated
  using (status = 'approved');

-- New tables are not exposed automatically in this project, so grant explicitly.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.customers, public.quotes, public.quote_files, public.quote_messages,
  public.orders, public.order_items, public.order_events, public.reviews to authenticated;
grant select on public.reviews to anon;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------- storage: customer uploads (photos, sketches, STL files) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('quote-files', 'quote-files', false, 52428800)   -- 50 MB per file
on conflict (id) do nothing;
-- No storage policies: uploads use short-lived signed upload URLs made by the server,
-- and files are read through signed URLs. The bucket is never public.
