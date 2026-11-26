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
    case
      when p_payment_method = 'cod' then 'pending'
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

  if v_calculated_total + (case when p_payment_method = 'cod' then 500 else 0 end) <> p_total_amount then
    raise exception 'Order total does not match the selected items and payment charges.';
  end if;

  return v_order;
end;
$$;
revoke all on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, jsonb, numeric) to service_role;
