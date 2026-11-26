create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  label text not null,
  pack_quantity integer not null check (pack_quantity > 0),
  selling_price numeric(10,2) not null check (selling_price >= 0),
  mrp numeric(10,2) check (mrp is null or mrp >= 0),
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  unique (product_id, position),
  check (mrp is null or selling_price <= mrp)
);

alter table public.products
  add column if not exists reviews jsonb not null default '[]'::jsonb;

insert into public.product_variants (product_id, label, pack_quantity, selling_price, mrp, position)
select id, '1 Pack', 1, selling_price, mrp, 0
from public.products
where selling_price is not null
  and not exists (select 1 from public.product_variants v where v.product_id = products.id);

update public.products
set is_visible = false, updated_at = now()
where is_visible
  and (select count(*) from public.product_variants v where v.product_id = products.id) < 3;

create index if not exists product_variants_product_position_idx
  on public.product_variants (product_id, position);

alter table public.product_variants enable row level security;

create policy "Published product variants are public" on public.product_variants
  for select using (
    exists (select 1 from public.products p where p.id = product_id and p.is_visible and not p.draft)
  );
create policy "Admins manage product variants" on public.product_variants
  for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.replace_product_variants(p_product_id uuid, p_variants jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_variants) <> 'array' or jsonb_array_length(p_variants) > 4 then
    raise exception 'Product variants must be a list of up to four options.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_variants) as item(
      id uuid, label text, pack_quantity integer, selling_price numeric, mrp numeric, position integer
    )
    where item.label is null or length(trim(item.label)) = 0
      or item.pack_quantity is null or item.pack_quantity < 1
      or item.selling_price is null or item.selling_price < 0
      or item.mrp < item.selling_price
      or item.position is null or item.position < 0
  ) then
    raise exception 'A product variant has invalid details or pricing.';
  end if;

  delete from public.product_variants
  where product_id = p_product_id
    and id not in (
      select item.id from jsonb_to_recordset(p_variants) as item(id uuid)
      where item.id is not null
    );

  insert into public.product_variants (id, product_id, label, pack_quantity, selling_price, mrp, position)
  select coalesce(item.id, gen_random_uuid()), p_product_id, trim(item.label),
    item.pack_quantity, item.selling_price, item.mrp, item.position
  from jsonb_to_recordset(p_variants) as item(
    id uuid, label text, pack_quantity integer, selling_price numeric, mrp numeric, position integer
  )
  on conflict (id) do update set
    label = excluded.label,
    pack_quantity = excluded.pack_quantity,
    selling_price = excluded.selling_price,
    mrp = excluded.mrp,
    position = excluded.position
  where public.product_variants.product_id = p_product_id;
end;
$$;
revoke all on function public.replace_product_variants(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_product_variants(uuid, jsonb) to service_role;

alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_label text,
  add column if not exists pack_quantity integer not null default 1 check (pack_quantity > 0);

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
  v_variant public.product_variants;
  v_calculated_total numeric := 0;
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
    if (v_item->>'quantity')::integer < 1 or (v_item->>'quantity')::integer > 20 then
      raise exception 'Cart quantity is invalid.';
    end if;

    select * into v_variant
    from public.product_variants
    where id = (v_item->>'variant_id')::uuid
      and product_id = (v_item->>'product_id')::uuid;

    if not found or v_variant.selling_price <> (v_item->>'unit_price')::numeric then
      raise exception 'A product variant is unavailable or has a changed price. Refresh your cart.';
    end if;

    update public.products
      set inventory = inventory - ((v_item->>'quantity')::integer * v_variant.pack_quantity),
          updated_at = now()
      where id = v_variant.product_id
        and is_visible and not draft
        and inventory >= ((v_item->>'quantity')::integer * v_variant.pack_quantity)
      returning * into v_product;

    if not found then
      raise exception 'A product is unavailable or has insufficient stock. Refresh your cart.';
    end if;

    v_calculated_total := v_calculated_total
      + v_variant.selling_price * (v_item->>'quantity')::integer;

    insert into public.order_items (
      order_id, product_id, product_name, quantity, unit_price, variant_id, variant_label, pack_quantity
    ) values (
      v_order.id, v_product.id, v_product.name, (v_item->>'quantity')::integer,
      v_variant.selling_price, v_variant.id, v_variant.label, v_variant.pack_quantity
    );
  end loop;

  if v_calculated_total <> p_total_amount then
    raise exception 'Order total does not match the selected variants.';
  end if;

  return v_order;
end;
$$;
revoke all on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) to service_role;
