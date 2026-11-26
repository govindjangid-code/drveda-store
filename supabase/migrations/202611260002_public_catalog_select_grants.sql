grant usage on schema public to anon, authenticated;

grant select on table
  public.products,
  public.product_images,
  public.product_variants
to anon, authenticated;
