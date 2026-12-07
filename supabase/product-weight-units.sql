begin;

do $migration$
begin
  if exists (select 1 from public.listings where unit = 'bags')
    or exists (select 1 from public.buy_requests where unit = 'bags')
    or exists (select 1 from public.marketplace_private_offers where unit = 'bags') then
    raise exception 'Product weight migration stopped: resolve existing bags-based listings, requests, or private offers to kg or tons before retrying. No values were converted.';
  end if;
end
$migration$;

update public.listings
set listing_type = 'single',
    smallest_package_weight = null,
    largest_package_weight = null,
    package_weight_unit = null
where listing_type <> 'single'
  or smallest_package_weight is not null
  or largest_package_weight is not null
  or package_weight_unit is not null;

update public.marketplace_private_offers
set listing_type = 'single',
    smallest_package_weight = null,
    largest_package_weight = null,
    package_weight_unit = null
where listing_type <> 'single'
  or smallest_package_weight is not null
  or largest_package_weight is not null
  or package_weight_unit is not null;

alter table public.listings
  drop constraint if exists listings_unit_check,
  drop constraint if exists listings_listing_type_check,
  drop constraint if exists listings_batch_weights_check;

alter table public.listings
  add constraint listings_unit_check check (unit in ('kg', 'tons')),
  add constraint listings_listing_type_check check (listing_type = 'single'),
  add constraint listings_batch_weights_check check (
    smallest_package_weight is null
    and largest_package_weight is null
    and package_weight_unit is null
  );

alter table public.buy_requests
  drop constraint if exists buy_requests_unit_check;

alter table public.buy_requests
  add constraint buy_requests_unit_check check (unit in ('kg', 'tons'));

alter table public.marketplace_private_offers
  drop constraint if exists marketplace_private_offers_unit_check;

do $migration$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.marketplace_private_offers'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%listing_type%'
        or pg_get_constraintdef(oid) ilike '%smallest_package_weight%'
        or pg_get_constraintdef(oid) ilike '%largest_package_weight%'
      )
  loop
    execute format('alter table public.marketplace_private_offers drop constraint %I', constraint_name);
  end loop;
end
$migration$;

alter table public.marketplace_private_offers
  add constraint marketplace_private_offers_unit_check check (unit in ('kg', 'tons')),
  add constraint marketplace_private_offers_listing_type_check check (listing_type = 'single'),
  add constraint marketplace_private_offers_single_weight_check check (
    smallest_package_weight is null
    and largest_package_weight is null
    and package_weight_unit is null
  );

commit;
