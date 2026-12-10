begin;

drop view if exists public.market_listing_feed;

alter table if exists public.listings
  drop column if exists product_certificate_path,
  drop column if exists stone_certificate_path;

alter table if exists public.marketplace_private_offers
  drop column if exists product_certificate_path,
  drop column if exists product_certificate_file_name,
  drop column if exists product_certificate_content_type,
  drop column if exists certificate_path,
  drop column if exists certificate_file_name,
  drop column if exists certificate_content_type;

do $cleanup$
begin
  if exists (
    select 1
    from storage.objects
    where bucket_id in ('product-certificates', 'private-offer-certificates')
  ) then
    raise exception 'Product-certificate storage is not empty. Run scripts/delete-product-certificate-storage.mjs --confirm-delete first.';
  end if;

  if exists (
    select 1
    from storage.buckets
    where id in ('product-certificates', 'private-offer-certificates')
  ) then
    raise exception 'Product-certificate buckets still exist. Run the storage cleanup script before applying this migration.';
  end if;
end;
$cleanup$;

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
  listing.minimum_purchase_unit
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id));

grant select on public.market_listing_feed to anon, authenticated;

notify pgrst, 'reload schema';

commit;
