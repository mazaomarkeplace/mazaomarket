create or replace function public.update_marketplace_listing_photos(
  p_website_user_id uuid,
  p_listing_id bigint,
  p_image_path text,
  p_image_gallery_paths text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_listing_photos$
declare
  selected_listing public.listings%rowtype;
begin
  if p_website_user_id is null or p_listing_id is null or p_listing_id < 1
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
    raise exception 'Choose valid product photos.' using errcode = '22023';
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
    raise exception 'Only an available approved listing can have its photos changed.'
      using errcode = '22023';
  end if;
  if p_image_path is distinct from selected_listing.image_path
    and left(p_image_path, length(p_website_user_id::text || '/' || p_listing_id::text || '/'))
      <> (p_website_user_id::text || '/' || p_listing_id::text || '/') then
    raise exception 'Choose a primary photo uploaded for this listing.'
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

  update public.listings
  set image_path = p_image_path,
      image_gallery_paths = p_image_gallery_paths
  where id = p_listing_id and website_user_id = p_website_user_id;

  return jsonb_build_object(
    'updated', true,
    'previous_image_path', selected_listing.image_path,
    'previous_image_gallery_paths', coalesce(selected_listing.image_gallery_paths, '{}'::text[])
  );
end;
$update_marketplace_listing_photos$;

revoke all on function public.update_marketplace_listing_photos(uuid, bigint, text, text[]) from public, anon, authenticated;
grant execute on function public.update_marketplace_listing_photos(uuid, bigint, text, text[]) to service_role;
