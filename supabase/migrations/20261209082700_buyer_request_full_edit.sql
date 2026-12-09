create or replace function public.update_marketplace_buyer_request_details(
  p_website_user_id uuid,
  p_request_id bigint,
  p_produce_name text,
  p_weight text,
  p_unit text,
  p_color text,
  p_shape text,
  p_quality text,
  p_offer numeric,
  p_currency text,
  p_location text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_buyer_request_details$
declare
  request_row public.buy_requests%rowtype;
  rounded_offer numeric;
begin
  if p_website_user_id is null or p_request_id is null or p_request_id < 1
    or p_produce_name is null or length(trim(p_produce_name)) not between 1 and 120
    or p_weight is null or length(trim(p_weight)) not between 1 and 80
    or p_unit is null or p_unit not in ('kg', 'tons')
    or p_color is null or length(trim(p_color)) > 100
    or p_shape is null or length(trim(p_shape)) > 200
    or p_quality is null or length(trim(p_quality)) > 200
    or p_offer is null or p_offer <= 0
    or p_currency is null or p_currency not in ('TZS', 'USD')
    or p_location is null or length(trim(p_location)) not between 1 and 200 then
    raise exception 'Enter valid buyer request details.' using errcode = '22023';
  end if;

  select * into request_row
  from public.buy_requests
  where id = p_request_id and website_user_id = p_website_user_id
  for update;
  if not found then
    raise exception 'This buyer request no longer exists or does not belong to your account.'
      using errcode = 'P0002';
  end if;

  if request_row.status <> 'approved' then
    raise exception 'Only an approved market request can be changed.'
      using errcode = '22023';
  end if;
  if exists (select 1 from public.marketplace_private_offer_threads where request_id = p_request_id) then
    raise exception 'A seller has already started a private offer for this request. It cannot be changed or deleted.'
      using errcode = '22023';
  end if;
  if p_currency = 'USD' and request_row.currency is distinct from 'USD'
    and not exists (select 1 from public.marketplace_settings where id = true and usd_enabled is true) then
    raise exception 'USD is disabled. Select TSh to update this request.'
      using errcode = '22023';
  end if;

  rounded_offer := round(p_offer, case when p_currency = 'TZS' then 0 else 2 end);
  if rounded_offer <= 0 or rounded_offer > 999999999999.99 then
    raise exception 'Enter an offer within the supported range.'
      using errcode = '22023';
  end if;

  update public.buy_requests
  set produce_name = trim(p_produce_name),
      weight = trim(p_weight),
      unit = p_unit,
      color = trim(p_color),
      shape = trim(p_shape),
      quality = coalesce(nullif(trim(p_quality), ''), 'Not specified'),
      offer = rounded_offer,
      currency = p_currency,
      location = trim(p_location)
  where id = p_request_id and website_user_id = p_website_user_id;

  return jsonb_build_object(
    'id', p_request_id,
    'produce_name', trim(p_produce_name),
    'weight', trim(p_weight),
    'unit', p_unit,
    'color', trim(p_color),
    'shape', trim(p_shape),
    'quality', coalesce(nullif(trim(p_quality), ''), 'Not specified'),
    'offer', rounded_offer,
    'currency', p_currency,
    'location', trim(p_location)
  );
end;
$update_marketplace_buyer_request_details$;

revoke all on function public.update_marketplace_buyer_request_details(uuid, bigint, text, text, text, text, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.update_marketplace_buyer_request_details(uuid, bigint, text, text, text, text, text, text, numeric, text, text) to service_role;
