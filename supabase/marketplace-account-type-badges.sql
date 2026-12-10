begin;

alter table public.listings
  add column if not exists other_details text;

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

drop view if exists public.market_listing_feed;

create view public.market_listing_feed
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

create or replace view public.marketplace_buy_requests
with (security_barrier = true)
as
select request.id, request.produce_name, request.weight, request.unit, request.color,
  request.shape, request.quality, request.offer, request.currency, request.location,
  request.status, request.created_at, request.is_active,
  (request.website_user_id is not null) as offer_enabled,
  account.account_type
from public.buy_requests as request
left join public.website_accounts as account on account.id = request.website_user_id
where private.is_market_open()
  and request.status = 'approved'
  and request.is_active = true
  and (request.website_user_id is null or private.is_website_account_active(request.website_user_id));

grant select on public.marketplace_listings, public.market_listing_feed, public.marketplace_buy_requests to anon, authenticated;

notify pgrst, 'reload schema';

commit;
