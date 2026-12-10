begin;

alter table public.listings
  add column if not exists estimated_delivery_days smallint,
  add column if not exists other_details text;

update public.listings
set estimated_delivery_days = 3
where estimated_delivery_days is null;

alter table public.listings
  alter column estimated_delivery_days set default 3,
  alter column estimated_delivery_days set not null;

alter table public.listings
  drop constraint if exists listings_estimated_delivery_days_check;
alter table public.listings
  add constraint listings_estimated_delivery_days_check
  check (estimated_delivery_days in (1, 2, 3));

create or replace view public.marketplace_listings
with (security_barrier = true)
as
select listing.id, listing.produce_name, listing.weight, listing.unit, listing.price, listing.currency,
  listing.country, listing.region, listing.district, listing.image_path, listing.status, listing.created_at, listing.is_active,
  exists (
    select 1 from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller,
  listing.listing_type, listing.smallest_package_weight, listing.largest_package_weight, listing.package_weight_unit,
  listing.seller_price, listing.platform_fee_rate, listing.platform_fee_amount, listing.color, listing.comment,
  listing.image_gallery_paths,
  listing.available_weight,
  listing.minimum_purchase_weight,
  account.account_type,
  listing.minimum_purchase_unit,
  listing.estimated_delivery_days,
  listing.other_details
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id));

create or replace view public.market_listing_feed
with (security_barrier = true)
as
select
  listing.id,
  listing.user_id,
  listing.website_user_id,
  listing.produce_name,
  listing.color,
  listing.comment,
  listing.listing_type,
  listing.weight,
  listing.unit,
  listing.smallest_package_weight,
  listing.largest_package_weight,
  listing.package_weight_unit,
  listing.seller_price,
  listing.platform_fee_rate,
  listing.platform_fee_amount,
  listing.price,
  listing.currency,
  listing.seller_name,
  listing.country,
  listing.region,
  listing.district,
  listing.street,
  listing.image_url,
  listing.image_path,
  listing.image_gallery_paths,
  listing.status,
  listing.is_active,
  listing.created_at,
  listing.marketplace_state,
  listing.review_message,
  exists (
    select 1 from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller,
  listing.available_weight,
  listing.minimum_purchase_weight,
  account.account_type,
  listing.minimum_purchase_unit,
  listing.estimated_delivery_days,
  listing.other_details
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id));

create or replace function public.update_marketplace_seller_listing_with_delivery(
  p_website_user_id uuid,
  p_listing_id bigint,
  p_produce_name text,
  p_weight numeric,
  p_minimum_purchase_weight numeric,
  p_minimum_purchase_unit text,
  p_unit text,
  p_estimated_delivery_days smallint,
  p_color text,
  p_comment text,
  p_seller_price numeric,
  p_currency text,
  p_country text,
  p_region text,
  p_district text,
  p_street text,
  p_image_path text,
  p_image_gallery_paths text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_seller_listing_with_delivery$
declare
  result jsonb;
begin
  if p_estimated_delivery_days is null or p_estimated_delivery_days not in (1, 2, 3) then
    raise exception 'Estimated arrival must be 1, 2, or 3 calendar days.'
      using errcode = '22023';
  end if;

  result := public.update_marketplace_seller_listing(
    p_website_user_id,
    p_listing_id,
    p_produce_name,
    p_weight,
    p_minimum_purchase_weight,
    p_minimum_purchase_unit,
    p_unit,
    p_color,
    p_comment,
    p_seller_price,
    p_currency,
    p_country,
    p_region,
    p_district,
    p_street,
    p_image_path,
    p_image_gallery_paths
  );

  update public.listings
  set estimated_delivery_days = p_estimated_delivery_days
  where id = p_listing_id
    and website_user_id = p_website_user_id;

  return result;
end;
$update_marketplace_seller_listing_with_delivery$;

revoke all on function public.update_marketplace_seller_listing_with_delivery(uuid, bigint, text, numeric, numeric, text, text, smallint, text, text, numeric, text, text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.update_marketplace_seller_listing_with_delivery(uuid, bigint, text, numeric, numeric, text, text, smallint, text, text, numeric, text, text, text, text, text, text, text[]) to service_role;

grant select on public.marketplace_listings, public.market_listing_feed to anon, authenticated;
notify pgrst, 'reload schema';

commit;
