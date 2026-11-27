alter table public.orders
  add column if not exists checkout_token uuid;

create unique index if not exists orders_checkout_token_idx
  on public.orders (checkout_token)
  where checkout_token is not null;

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
  if p_payment_method not in ('upi', 'razorpay') then
    raise exception 'Only verified online payment methods are accepted.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart must contain at least one product.';
  end if;

  insert into public.orders (
    customer_name, email, phone, address, payment_method, payment_status,
    transaction_reference, razorpay_order_id, total_amount
  ) values (
    p_customer_name, p_email, p_phone, p_address, p_payment_method,
    case
      when p_payment_method = 'upi' and p_razorpay_order_id is null then 'pending'
      else 'paid'
    end,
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

    select * into v_product
    from public.products
    where id = v_variant.product_id and is_visible and not draft;

    if not found then
      raise exception 'A product is unavailable. Refresh your cart.';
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
    raise exception 'Order total does not match the selected items.';
  end if;

  return v_order;
end;
$$;

create or replace function public.place_order(
  p_customer_name text,
  p_email text,
  p_phone text,
  p_address jsonb,
  p_payment_method text,
  p_transaction_reference text,
  p_razorpay_order_id text,
  p_items jsonb,
  p_total_amount numeric,
  p_checkout_token uuid
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  if p_checkout_token is null then
    raise exception 'Checkout token is required.';
  end if;
  if p_payment_method <> 'upi' then
    raise exception 'Only direct UPI checkout is accepted.';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_checkout_token::text));
  select * into v_order
  from public.orders
  where checkout_token = p_checkout_token
  for update;

  if found then
    if v_order.customer_name <> p_customer_name
      or v_order.email <> p_email
      or v_order.phone <> p_phone
      or v_order.address <> p_address
      or v_order.total_amount <> p_total_amount
      or jsonb_array_length(p_items) <> (
        select count(*) from public.order_items where order_id = v_order.id
      )
      or exists (
        select 1
        from jsonb_array_elements(p_items) item
        where not exists (
          select 1
          from public.order_items order_item
          where order_item.order_id = v_order.id
            and order_item.product_id = (item->>'product_id')::uuid
            and order_item.variant_id = (item->>'variant_id')::uuid
            and order_item.quantity = (item->>'quantity')::integer
            and order_item.unit_price = (item->>'unit_price')::numeric
        )
      ) then
      raise exception 'Checkout token was already used for a different order.';
    end if;
    return v_order;
  end if;

  v_order := public.place_order(
    p_customer_name,
    p_email,
    p_phone,
    p_address,
    p_payment_method,
    p_transaction_reference,
    p_razorpay_order_id,
    p_items,
    p_total_amount
  );

  update public.orders
  set checkout_token = p_checkout_token
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) from public, anon, authenticated;
revoke all on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric, uuid) from public, anon, authenticated;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) to service_role;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric, uuid) to service_role;
