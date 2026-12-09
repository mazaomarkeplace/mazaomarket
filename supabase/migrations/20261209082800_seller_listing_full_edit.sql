begin;

create or replace function public.update_marketplace_seller_listing(
  p_website_user_id uuid,
  p_listing_id bigint,
  p_produce_name text,
  p_weight numeric,
  p_minimum_purchase_weight numeric,
  p_unit text,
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
as $update_marketplace_seller_listing$
declare
  selected_listing public.listings%rowtype;
  rounded_price numeric;
  fee_amount numeric;
begin
  if p_website_user_id is null or p_listing_id is null or p_listing_id < 1
    or p_produce_name is null or length(trim(p_produce_name)) not between 1 and 120
    or p_weight is null or p_weight <= 0 or p_weight > 999999999999.99
    or p_minimum_purchase_weight is null or p_minimum_purchase_weight <= 0
    or p_minimum_purchase_weight > p_weight
    or p_unit is null or p_unit not in ('kg', 'tons')
    or (p_color is not null and length(trim(p_color)) > 60)
    or (p_comment is not null and (
      length(trim(p_comment)) > 100
      or position(chr(10) in p_comment) > 0
      or position(chr(13) in p_comment) > 0
    ))
    or p_seller_price is null or p_seller_price <= 0 or p_seller_price > 999999999999.99
    or p_currency is null or p_currency not in ('TZS', 'USD')
    or p_country is null or length(trim(p_country)) not between 1 and 100
    or p_region is null or length(trim(p_region)) not between 1 and 100
    or p_district is null or length(trim(p_district)) not between 1 and 100
    or p_street is null or length(trim(p_street)) not between 1 and 300
    or p_image_path is null or length(trim(p_image_path)) = 0
    or left(p_image_path, length(p_website_user_id::text) + 1) <> (p_website_user_id::text || '/')
    or p_image_path like '%..%'
    or p_image_gallery_paths is null
    or cardinality(p_image_gallery_paths) > 2
    or exists (
      select 1
      from unnest(p_image_gallery_paths) as gallery(path)
      where gallery.path is null
        or left(gallery.path, length(p_website_user_id::text) + 1) <> (p_website_user_id::text || '/')
        or gallery.path like '%..%'
    )
    or cardinality(p_image_gallery_paths) <> (
      select count(distinct gallery.path)
      from unnest(p_image_gallery_paths) as gallery(path)
    ) then
    raise exception 'Enter valid listing details and choose valid product photos.'
      using errcode = '22023';
  end if;

  select * into selected_listing
  from public.listings
  where id = p_listing_id and website_user_id = p_website_user_id
  for update;
  if not found then
    raise exception 'This produce listing no longer exists or does not belong to your account.'
      using errcode = 'P0002';
  end if;
  if selected_listing.status <> 'approved'
    or selected_listing.is_active is not true
    or selected_listing.marketplace_state is distinct from 'available' then
    raise exception 'Only an available approved listing can be changed.'
      using errcode = '22023';
  end if;
  if exists (select 1 from public.marketplace_cart_items where listing_id = p_listing_id) then
    raise exception 'This produce listing is in a buyer cart. It cannot be changed until it is removed from the cart.'
      using errcode = '22023';
  end if;
  if exists (select 1 from public.marketplace_order_items where listing_id = p_listing_id) then
    raise exception 'This produce listing is linked to an order and cannot be changed.'
      using errcode = '22023';
  end if;
  if p_image_path is distinct from selected_listing.image_path
    and left(p_image_path, length(p_website_user_id::text || '/' || p_listing_id::text || '/'))
      <> (p_website_user_id::text || '/' || p_listing_id::text || '/') then
    raise exception 'Choose a primary photo uploaded for this listing.'
      using errcode = '22023';
  end if;
  if exists (
    select 1
    from unnest(p_image_gallery_paths) as gallery(path)
    where not gallery.path = any(coalesce(selected_listing.image_gallery_paths, '{}'::text[]))
      and left(gallery.path, length(p_website_user_id::text || '/' || p_listing_id::text || '/'))
        <> (p_website_user_id::text || '/' || p_listing_id::text || '/')
  ) then
    raise exception 'One of the selected additional photos does not belong to this listing.'
      using errcode = '22023';
  end if;
  if p_currency is distinct from selected_listing.currency and p_currency = 'USD'
    and not exists (
      select 1 from public.marketplace_settings
      where id = true and usd_enabled is true
    ) then
    raise exception 'USD is disabled. Select TSh to update this listing.'
      using errcode = '22023';
  end if;

  rounded_price := round(p_seller_price, case when p_currency = 'TZS' then 0 else 2 end);
  fee_amount := round(rounded_price * selected_listing.platform_fee_rate, case when p_currency = 'TZS' then 0 else 2 end);
  if rounded_price <= 0 or rounded_price > 999999999999.99
    or rounded_price + fee_amount > 999999999999.99 then
    raise exception 'Enter a price within the supported range.'
      using errcode = '22023';
  end if;

  if p_currency is distinct from selected_listing.currency then
    update public.listings
    set produce_name = trim(p_produce_name),
        weight = p_weight,
        available_weight = p_weight,
        minimum_purchase_weight = p_minimum_purchase_weight,
        unit = p_unit,
        color = nullif(trim(p_color), ''),
        comment = nullif(trim(p_comment), ''),
        seller_price = rounded_price,
        currency = p_currency,
        country = trim(p_country),
        region = trim(p_region),
        district = trim(p_district),
        street = trim(p_street),
        image_path = p_image_path,
        image_gallery_paths = p_image_gallery_paths
    where id = p_listing_id and website_user_id = p_website_user_id;
  else
    update public.listings
    set produce_name = trim(p_produce_name),
        weight = p_weight,
        available_weight = p_weight,
        minimum_purchase_weight = p_minimum_purchase_weight,
        unit = p_unit,
        color = nullif(trim(p_color), ''),
        comment = nullif(trim(p_comment), ''),
        seller_price = rounded_price,
        country = trim(p_country),
        region = trim(p_region),
        district = trim(p_district),
        street = trim(p_street),
        image_path = p_image_path,
        image_gallery_paths = p_image_gallery_paths
    where id = p_listing_id and website_user_id = p_website_user_id;
  end if;

  return jsonb_build_object(
    'updated', true,
    'previous_image_path', selected_listing.image_path,
    'previous_image_gallery_paths', coalesce(selected_listing.image_gallery_paths, '{}'::text[])
  );
end;
$update_marketplace_seller_listing$;

revoke all on function public.update_marketplace_seller_listing(uuid, bigint, text, numeric, numeric, text, text, text, numeric, text, text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.update_marketplace_seller_listing(uuid, bigint, text, numeric, numeric, text, text, text, numeric, text, text, text, text, text, text, text[]) to service_role;

commit;
