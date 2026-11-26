create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sku text not null unique,
  category text not null default 'Uncategorized',
  mrp numeric(10,2),
  selling_price numeric(10,2),
  discount_percent numeric(5,2) not null default 0,
  description text not null default 'DRAFT: Product description requires admin review.',
  ingredients text[] not null default '{}',
  benefits text[] not null default '{}',
  usage_instructions text not null default 'DRAFT: Usage instructions require admin review.',
  specifications jsonb not null default '{}'::jsonb,
  inventory integer not null default 0 check (inventory >= 0),
  is_visible boolean not null default false,
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  draft boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_price check (mrp is null or mrp >= 0),
  constraint valid_selling_price check (selling_price is null or selling_price >= 0),
  constraint valid_discount check (discount_percent >= 0 and discount_percent <= 100)
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  alt_text text not null default '',
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  unique (product_id, position)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('DR' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  customer_name text not null,
  email text not null,
  phone text not null,
  address jsonb not null,
  payment_method text not null check (payment_method in ('cod', 'razorpay', 'upi')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  transaction_reference text,
  razorpay_order_id text unique,
  total_amount numeric(10,2) not null check (total_amount >= 0),
  status text not null default 'placed' check (status in ('placed', 'processing', 'shipped', 'delivered', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0)
);

create table if not exists public.admin_activity_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.replace_product_images(p_product_id uuid, p_images jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_images) <> 'array' or jsonb_array_length(p_images) > 30 then
    raise exception 'Product image list is invalid.';
  end if;
  delete from public.product_images where product_id = p_product_id;
  insert into public.product_images (product_id, storage_path, alt_text, position)
    select p_product_id, item.storage_path, item.alt_text, item.position
    from jsonb_to_recordset(p_images) as item(storage_path text, alt_text text, position integer);
end;
$$;
revoke all on function public.replace_product_images(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_product_images(uuid, jsonb) to service_role;

create or replace function public.place_order(
  p_customer_name text,
  p_email text,
  p_phone text,
  p_address jsonb,
  p_payment_method text,
  p_transaction_reference text,
  p_razorpay_order_id text,
  p_items jsonb,
  p_total_amount numeric
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart must contain at least one product.';
  end if;

  insert into public.orders (
    customer_name, email, phone, address, payment_method, payment_status,
    transaction_reference, razorpay_order_id, total_amount
  ) values (
    p_customer_name, p_email, p_phone, p_address, p_payment_method,
    case when p_payment_method = 'cod' then 'pending' else 'paid' end,
    p_transaction_reference, p_razorpay_order_id, p_total_amount
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    update public.products
      set inventory = inventory - (v_item->>'quantity')::integer,
          updated_at = now()
      where id = (v_item->>'product_id')::uuid
        and is_visible and not draft
        and inventory >= (v_item->>'quantity')::integer
        and selling_price = (v_item->>'unit_price')::numeric
      returning * into v_product;

    if not found then
      raise exception 'A product is unavailable, out of stock, or has a changed price. Refresh your cart.';
    end if;

    insert into public.order_items (order_id, product_id, product_name, quantity, unit_price)
    values (v_order.id, v_product.id, v_product.name, (v_item->>'quantity')::integer, v_product.selling_price);
  end loop;

  return v_order;
end;
$$;
revoke all on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) to service_role;

create index if not exists products_visible_idx on public.products (is_visible, is_featured, is_best_seller);
create index if not exists product_images_product_position_idx on public.product_images (product_id, position);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create unique index if not exists orders_transaction_reference_idx
  on public.orders (transaction_reference) where transaction_reference is not null;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products'
    ) then
    alter publication supabase_realtime add table public.products;
  end if;
end;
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
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admin_activity_log enable row level security;

create policy "Profiles are readable by their owner" on public.profiles
  for select using (id = (select auth.uid()));
create policy "Admins can manage profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Published products are public" on public.products
  for select using (is_visible and not draft);
create policy "Admins manage products" on public.products
  for all using (public.is_admin()) with check (public.is_admin());
create policy "Published product images are public" on public.product_images
  for select using (
    exists (select 1 from public.products p where p.id = product_id and p.is_visible and not p.draft)
  );
create policy "Admins manage product images" on public.product_images
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Admins view orders" on public.orders
  for select using (public.is_admin());
create policy "Admins manage orders" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());
create policy "Admins view order items" on public.order_items
  for select using (public.is_admin());
create policy "Admins read activity log" on public.admin_activity_log
  for select using (public.is_admin());
create policy "Admins write activity log" on public.admin_activity_log
  for insert with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = true, file_size_limit = 10485760;

create policy "Public can view product images" on storage.objects
  for select using (bucket_id = 'product-images');
create policy "Admins upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());
create policy "Admins update product images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());
create policy "Admins delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

insert into public.products (slug, name, sku, category)
values
  ('under-eye-roll-on', 'Under Eye Roll-On', 'DRAFT-EYE-001', 'Roll-ons'),
  ('magic-glow-roll-on', 'Magic Glow Roll-On', 'DRAFT-GLOW-001', 'Roll-ons'),
  ('deep-sleep-roll-on', 'Deep Sleep Roll-On', 'DRAFT-SLEEP-001', 'Roll-ons'),
  ('d-tan-whipped-mousse-body-wash', 'D-Tan Whipped Mousse Body Wash', 'DRAFT-BODY-001', 'Body care'),
  ('watermelon-body-sugar-scrub', 'Watermelon Body Sugar Scrub', 'DRAFT-SCRUB-001', 'Body care'),
  ('instant-hairfall-repair-serum', 'Instant Hairfall Repair Serum', 'DRAFT-HAIR-001', 'Hair care'),
  ('instant-glow-face-serum', 'Instant Glow Face Serum', 'DRAFT-SERUM-001', 'Skincare'),
  ('instant-tan-removal-peel', 'Instant Tan Removal Peel', 'DRAFT-PEEL-001', 'Skincare'),
  ('stretch-mark-care-roll-on', 'Stretch Mark Care Roll-On', 'DRAFT-STRETCH-001', 'Roll-ons'),
  ('pain-relief-roll-on', 'Pain Relief Roll-On', 'DRAFT-PAIN-001', 'Roll-ons'),
  ('de-stress-focus-roll-on', 'De-Stress & Focus Roll-On', 'DRAFT-FOCUS-001', 'Roll-ons')
on conflict (slug) do nothing;
