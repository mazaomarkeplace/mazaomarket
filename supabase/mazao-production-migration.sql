begin;

do $migration$
declare
  item record;
  has_old_column boolean;
  has_new_column boolean;
begin
  for item in
    select *
    from (values
      ('listings', 'mineral_name', 'produce_name'),
      ('listings', 'smallest_stone_weight', 'smallest_package_weight'),
      ('listings', 'largest_stone_weight', 'largest_package_weight'),
      ('listings', 'stone_weight_unit', 'package_weight_unit'),
      ('buy_requests', 'mineral_name', 'produce_name'),
      ('marketplace_order_items', 'mineral_name', 'produce_name'),
      ('marketplace_order_items', 'mineral_color', 'produce_color'),
      ('marketplace_order_items', 'mineral_shape', 'produce_shape'),
      ('marketplace_order_items', 'mineral_quality', 'produce_quality'),
      ('marketplace_order_items', 'mineral_country', 'produce_country'),
      ('marketplace_order_items', 'mineral_region', 'produce_region'),
      ('marketplace_order_items', 'mineral_district', 'produce_district'),
      ('marketplace_private_offers', 'mineral_name', 'produce_name'),
      ('marketplace_private_offers', 'smallest_stone_weight', 'smallest_package_weight'),
      ('marketplace_private_offers', 'largest_stone_weight', 'largest_package_weight'),
      ('marketplace_private_offers', 'stone_weight_unit', 'package_weight_unit')
    ) as renames(table_name, old_name, new_name)
  loop
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = item.table_name
        and column_name = item.old_name
    ) into has_old_column;

    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = item.table_name
        and column_name = item.new_name
    ) into has_new_column;

    if has_old_column and has_new_column then
      raise exception 'Both %.% and %.% exist; refusing to guess which data to keep.',
        item.table_name, item.old_name, item.table_name, item.new_name;
    elsif has_old_column then
      execute format('alter table public.%I rename column %I to %I',
        item.table_name, item.old_name, item.new_name);
    elsif not has_new_column then
      raise exception 'Neither %.% nor %.% exists.',
        item.table_name, item.old_name, item.table_name, item.new_name;
    end if;
  end loop;
end
$migration$;

do $migration$
begin
  if exists (
    select 1 from public.listings
    where unit not in ('kg', 'tons', 'bags')
       or package_weight_unit is not null and package_weight_unit <> 'kg'
  ) or exists (
    select 1 from public.buy_requests where unit not in ('kg', 'tons', 'bags')
  ) or exists (
    select 1 from public.marketplace_order_items where unit not in ('kg', 'tons', 'bags')
  ) or exists (
    select 1 from public.marketplace_private_offers
    where unit not in ('kg', 'tons', 'bags')
       or package_weight_unit is not null and package_weight_unit <> 'kg'
  ) then
    raise exception 'Legacy non-produce weight units exist. Convert those records explicitly before migrating.';
  end if;

  if exists (
    select 1 from public.buy_requests
    where char_length(shape) > 200
  ) or exists (
    select 1 from public.marketplace_private_offers
    where shape not in ('Cut', 'Uncut', 'Processed', 'Unprocessed')
  ) or exists (
    select 1 from public.marketplace_order_items
    where produce_shape not in ('Cut', 'Uncut', 'Processed', 'Unprocessed')
  ) then
    raise exception 'Unexpected shape values exist. Map those records explicitly before migrating.';
  end if;
end
$migration$;

alter table public.listings
  drop constraint if exists listings_unit_check,
  drop constraint if exists listings_stone_weight_unit_check,
  drop constraint if exists listings_package_weight_unit_check,
  drop constraint if exists listings_batch_weights_check;

alter table public.listings
  add constraint listings_unit_check check (unit in ('kg', 'tons', 'bags')),
  add constraint listings_package_weight_unit_check
    check (package_weight_unit is null or package_weight_unit = 'kg'),
  add constraint listings_batch_weights_check check (
    (listing_type = 'single'
      and smallest_package_weight is null
      and largest_package_weight is null
      and package_weight_unit is null)
    or
    (listing_type = 'batch'
      and smallest_package_weight is not null
      and largest_package_weight is not null
      and smallest_package_weight > 0
      and largest_package_weight >= smallest_package_weight
      and package_weight_unit is not null
      and (unit = 'bags' or largest_package_weight <= weight * case unit when 'tons' then 1000 else 1 end))
  );

alter table public.buy_requests
  drop constraint if exists buy_requests_unit_check,
  drop constraint if exists buy_requests_shape_check,
  drop constraint if exists buy_requests_shape_length_check;

update public.buy_requests
set shape = case shape when 'Cut' then 'Processed' when 'Uncut' then 'Unprocessed' else shape end;

alter table public.buy_requests
  add constraint buy_requests_unit_check check (unit in ('kg', 'tons', 'bags')),
  add constraint buy_requests_shape_length_check check (char_length(shape) <= 200);

alter table public.marketplace_private_offers
  drop constraint if exists marketplace_private_offers_check,
  drop constraint if exists marketplace_private_offers_unit_check,
  drop constraint if exists marketplace_private_offers_stone_weight_unit_check,
  drop constraint if exists marketplace_private_offers_package_weight_unit_check,
  drop constraint if exists marketplace_private_offers_shape_check;

update public.marketplace_private_offers
set shape = case shape when 'Cut' then 'Processed' when 'Uncut' then 'Unprocessed' else shape end;
update public.marketplace_order_items
set produce_shape = case produce_shape when 'Cut' then 'Processed' when 'Uncut' then 'Unprocessed' else produce_shape end;

alter table public.marketplace_private_offers
  add constraint marketplace_private_offers_unit_check check (unit in ('kg', 'tons', 'bags')),
  add constraint marketplace_private_offers_package_weight_unit_check
    check (package_weight_unit is null or package_weight_unit = 'kg'),
  add constraint marketplace_private_offers_shape_check check (shape in ('Processed', 'Unprocessed')),
  add constraint marketplace_private_offers_check check (
    (listing_type = 'single'
      and smallest_package_weight is null
      and largest_package_weight is null
      and package_weight_unit is null)
    or
    (listing_type = 'batch'
      and smallest_package_weight > 0
      and largest_package_weight >= smallest_package_weight
      and package_weight_unit is not null
      and (unit = 'bags' or largest_package_weight <= weight * case unit when 'tons' then 1000 else 1 end))
  );

do $migration$
declare
  item record;
  has_old_column boolean;
  has_new_column boolean;
begin
  for item in
    select *
    from (values
      ('marketplace_listings', 'mineral_name', 'produce_name'),
      ('marketplace_listings', 'smallest_stone_weight', 'smallest_package_weight'),
      ('marketplace_listings', 'largest_stone_weight', 'largest_package_weight'),
      ('marketplace_listings', 'stone_weight_unit', 'package_weight_unit'),
      ('marketplace_buy_requests', 'mineral_name', 'produce_name'),
      ('market_listing_feed', 'mineral_name', 'produce_name'),
      ('market_listing_feed', 'smallest_stone_weight', 'smallest_package_weight'),
      ('market_listing_feed', 'largest_stone_weight', 'largest_package_weight'),
      ('market_listing_feed', 'stone_weight_unit', 'package_weight_unit')
    ) as renames(view_name, old_name, new_name)
  loop
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = item.view_name
        and column_name = item.old_name
    ) into has_old_column;

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = item.view_name
        and column_name = item.new_name
    ) into has_new_column;

    if has_old_column and has_new_column then
      raise exception 'Both view columns %.% and %.% exist.',
        item.view_name, item.old_name, item.view_name, item.new_name;
    elsif has_old_column then
      execute format('alter view public.%I rename column %I to %I',
        item.view_name, item.old_name, item.new_name);
    elsif not has_new_column then
      raise exception 'Neither view column %.% nor %.% exists.',
        item.view_name, item.old_name, item.view_name, item.new_name;
    end if;
  end loop;
end
$migration$;

do $migration$
declare
  fn record;
  definition text;
  signature text;
  arg_names_changed boolean;
begin
  for fn in
    select n.nspname as schema_name,
      p.proname as function_name,
      p.oid::regprocedure::text as signature,
      p.proargnames as arg_names,
      p.prosrc as source,
      pg_get_functiondef(p.oid) as function_definition,
      obj_description(p.oid, 'pg_proc') as function_comment
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosrc ~* 'mineral_name|stone_weight|mineral_(color|shape|quality|country|region|district)'
    order by n.nspname, p.proname
  loop
    definition := fn.function_definition;
    definition := replace(definition, 'smallest_stone_weight', 'smallest_package_weight');
    definition := replace(definition, 'largest_stone_weight', 'largest_package_weight');
    definition := replace(definition, 'stone_weight_unit', 'package_weight_unit');
    definition := replace(definition, 'mineral_name', 'produce_name');
    definition := replace(definition, 'mineral_color', 'produce_color');
    definition := replace(definition, 'mineral_shape', 'produce_shape');
    definition := replace(definition, 'mineral_quality', 'produce_quality');
    definition := replace(definition, 'mineral_country', 'produce_country');
    definition := replace(definition, 'mineral_region', 'produce_region');
    definition := replace(definition, 'mineral_district', 'produce_district');

    signature := fn.signature;
    arg_names_changed := fn.arg_names && array[
      'p_mineral_name',
      'p_smallest_stone_weight',
      'p_largest_stone_weight',
      'p_stone_weight_unit'
    ]::text[];

    if arg_names_changed then
      execute format('drop function %s', signature);
    end if;

    execute definition;
    execute format(
      'revoke all on function %s from public, anon, authenticated, service_role',
      signature
    );

    if fn.schema_name = 'public' then
      execute format('grant execute on function %s to service_role', signature);
    end if;

    if fn.function_comment is not null then
      execute format('comment on function %s is %L', signature, fn.function_comment);
    end if;
  end loop;
end
$migration$;

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('produce-images', 'produce-images', false, array['image/png', 'image/jpeg'], 5242880)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    allowed_mime_types = excluded.allowed_mime_types,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Owners upload mineral images" on storage.objects;
drop policy if exists "Public can read approved mineral images" on storage.objects;
drop policy if exists "Owners upload produce images" on storage.objects;
drop policy if exists "Owners and reviewers read produce images" on storage.objects;
drop policy if exists "Public can read approved produce images" on storage.objects;

create policy "Owners upload produce images" on storage.objects for insert to authenticated
with check (
  bucket_id = 'produce-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Owners and reviewers read produce images" on storage.objects for select to authenticated
using (
  bucket_id = 'produce-images'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_admin())
    or exists (
      select 1 from public.marketplace_listings
      where image_path = name or image_gallery_paths @> array[name]::text[]
    )
  )
);

create policy "Public can read approved produce images" on storage.objects for select to anon, authenticated
using (
  bucket_id = 'produce-images'
  and exists (
    select 1 from public.marketplace_listings
    where image_path = name or image_gallery_paths @> array[name]::text[]
  )
);

notify pgrst, 'reload schema';

commit;
