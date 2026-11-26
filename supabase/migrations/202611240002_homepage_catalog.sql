insert into public.products (slug, name, sku, category)
values ('instant-hair-removal-spray', 'Instant Hair Removal Spray', 'DRAFT-HAIR-REMOVAL-001', 'Body care')
on conflict (slug) do nothing;

update public.products
set is_featured = true, is_best_seller = true
where slug in ('under-eye-roll-on', 'magic-glow-roll-on', 'deep-sleep-roll-on');
