begin;

alter table public.website_accounts
  add column if not exists account_type text not null default 'individual_trader';

alter table public.website_accounts
  alter column account_type set default 'individual_trader',
  drop constraint if exists website_accounts_account_type_check;

update public.website_accounts
set account_type = 'individual_trader'
where account_type = 'individual';

alter table public.website_accounts
  add constraint website_accounts_account_type_check
  check (account_type in ('individual_trader', 'farmer_producer', 'company'));

create or replace function private.auto_publish_eligible_submissions(
  p_website_user_id uuid default null,
  p_profile_user_id uuid default null,
  p_all_pending boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $auto_publish_eligible_submissions$
declare
  previous_auto_publish_flag text;
begin
  if not exists (
    select 1
    from public.marketplace_settings as settings
    where settings.id = true
      and settings.auto_publish_submissions = true
  ) then
    return;
  end if;

  previous_auto_publish_flag := current_setting('app.auto_publishing_submissions', true);
  perform set_config('app.auto_publishing_submissions', 'on', true);

  update public.listings as listing
  set status = 'approved',
      review_message = null,
      reviewed_by = null,
      reviewed_at = null
  where listing.status = 'pending'
    and (
      p_all_pending
      or (p_website_user_id is not null and listing.website_user_id = p_website_user_id)
      or (p_profile_user_id is not null and listing.user_id = p_profile_user_id)
    )
    and (
      listing.website_user_id is null
      or (
        private.is_website_account_active(listing.website_user_id)
        and (
          exists (
            select 1
            from public.website_accounts as account
            where account.id = listing.website_user_id
              and account.account_type = 'farmer_producer'
          )
          or exists (
            select 1
            from public.website_account_certificates as certificate
            where certificate.website_user_id = listing.website_user_id
              and certificate.status = 'approved'
          )
        )
      )
    );

  update public.buy_requests as request
  set status = 'approved',
      review_message = null,
      reviewed_by = null,
      reviewed_at = null
  where request.status = 'pending'
    and (
      p_all_pending
      or (p_website_user_id is not null and request.website_user_id = p_website_user_id)
      or (p_profile_user_id is not null and request.user_id = p_profile_user_id)
    )
    and (
      request.website_user_id is null
      or private.is_website_account_active(request.website_user_id)
    );

  perform set_config('app.auto_publishing_submissions', coalesce(previous_auto_publish_flag, ''), true);
end;
$auto_publish_eligible_submissions$;

create or replace function private.enforce_auto_publish_eligibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $enforce_auto_publish_eligibility$
declare
  automatic_mode boolean;
  status_changed boolean;
begin
  select settings.auto_publish_submissions into automatic_mode
  from public.marketplace_settings as settings
  where settings.id = true;

  if coalesce(automatic_mode, false) then
    if tg_op = 'INSERT' then
      status_changed := true;
    else
      status_changed := new.status is distinct from old.status;
    end if;
    if status_changed
      and new.status in ('approved', 'rejected')
      and current_setting('app.auto_publishing_submissions', true) is distinct from 'on' then
      raise exception 'Administrative review is disabled while automatic publishing is on.'
        using errcode = '23514';
    end if;
  end if;

  if not coalesce(automatic_mode, false)
    or new.status <> 'approved'
    or new.website_user_id is null then
    return new;
  end if;

  if not private.is_website_account_active(new.website_user_id) then
    raise exception 'An active account subscription is required before this post can be published.'
      using errcode = '23514';
  end if;

  if tg_table_name = 'listings' and not exists (
    select 1
    from public.website_accounts as account
    where account.id = new.website_user_id
      and (
        account.account_type = 'farmer_producer'
        or exists (
          select 1
          from public.website_account_certificates as certificate
          where certificate.website_user_id = account.id
            and certificate.status = 'approved'
        )
      )
  ) then
    raise exception 'An approved seller licence is required before this listing can be published.'
      using errcode = '23514';
  end if;

  return new;
end;
$enforce_auto_publish_eligibility$;

create or replace function public.send_marketplace_private_offer(
  p_seller_id uuid,
  p_request_id bigint,
  p_thread_id uuid,
  p_produce_name text,
  p_listing_type text,
  p_weight numeric,
  p_unit text,
  p_smallest_package_weight numeric,
  p_largest_package_weight numeric,
  p_package_weight_unit text,
  p_color text,
  p_shape text,
  p_quality text,
  p_image_path text,
  p_country text,
  p_region text,
  p_district text,
  p_seller_amount numeric,
  p_currency text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $send_marketplace_private_offer$
declare
  request_row public.buy_requests%rowtype;
  selected_thread public.marketplace_private_offer_threads%rowtype;
  fee_rate numeric(7, 6);
  rounded_seller_amount numeric(14, 2);
  fee_amount numeric(14, 2);
  buyer_total numeric(14, 2);
  new_offer_id uuid;
  item_inventory_key text;
begin
  if p_produce_name is null or length(trim(p_produce_name)) not between 1 and 120
    or p_listing_type not in ('single', 'batch')
    or p_weight is null or p_weight <= 0
    or p_unit not in ('kg', 'tons', 'bags')
    or p_color is null or length(trim(p_color)) not between 1 and 100
    or p_shape is null or char_length(trim(p_shape)) > 500
    or p_quality is null or length(trim(p_quality)) not between 1 and 200
    or p_image_path is null or length(p_image_path) > 500
    or p_country is null or length(trim(p_country)) not between 1 and 100
    or p_region is null or length(trim(p_region)) not between 1 and 100
    or p_district is null or length(trim(p_district)) not between 1 and 100
    or p_seller_amount is null or p_seller_amount <= 0
    or p_currency not in ('TZS', 'USD')
    or (p_listing_type = 'single' and (p_smallest_package_weight is not null or p_largest_package_weight is not null or p_package_weight_unit is not null))
    or (p_listing_type = 'batch' and (
      p_smallest_package_weight is null or p_smallest_package_weight <= 0
      or p_largest_package_weight is null or p_largest_package_weight < p_smallest_package_weight
      or p_package_weight_unit <> 'kg'
      or (p_unit <> 'bags' and p_largest_package_weight > p_weight * case p_unit when 'tons' then 1000 else 1 end)
    )) then
    raise exception 'Check all private produce offer details and try again.' using errcode = '22023';
  end if;
  if not private.is_market_open() then
    raise exception 'The marketplace is closed. Please send offers when it reopens.' using errcode = '22023';
  end if;

  perform 1 from public.website_accounts
  where id = p_seller_id and is_active = true
  for update;
  if not found then raise exception 'An active seller account is required.' using errcode = '42501'; end if;

  if not exists (
    select 1 from public.account_subscriptions as subscription
    where subscription.website_user_id = p_seller_id
      and subscription.status = 'active'
      and subscription.starts_at <= now()
      and subscription.expires_at > now()
  ) then
    raise exception 'An active seller subscription is required to send a private offer.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.website_accounts as account
    where account.id = p_seller_id
      and (
        account.account_type = 'farmer_producer'
        or exists (
          select 1 from public.website_account_certificates as certificate
          where certificate.website_user_id = account.id and certificate.status = 'approved'
        )
      )
  ) then
    raise exception 'An approved seller licence is required to send a private produce offer.' using errcode = '42501';
  end if;
  if split_part(p_image_path, '/', 1) <> p_seller_id::text then
    raise exception 'The produce photo must belong to your seller account.' using errcode = '42501';
  end if;

  select * into request_row
  from public.buy_requests
  where id = p_request_id
    and status = 'approved'
    and is_active = true
    and website_user_id is not null
  for update;
  if not found then raise exception 'This buyer request is no longer accepting offers.' using errcode = '22023'; end if;
  if request_row.website_user_id = p_seller_id then
    raise exception 'You cannot send an offer to your own buying request.' using errcode = '42501';
  end if;
  if not private.is_website_account_active(request_row.website_user_id) then
    raise exception 'This buyer request is no longer eligible for offers.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from public.marketplace_order_items as order_item
    join public.marketplace_private_offers as existing_offer on existing_offer.id = order_item.private_offer_id
    join public.marketplace_private_offer_threads as existing_thread on existing_thread.id = existing_offer.thread_id
    where existing_thread.request_id = p_request_id
      and order_item.status in ('awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped', 'delivered', 'disputed', 'payout_due', 'payout_paid', 'refund_due')
  ) then
    raise exception 'This buyer request already has an active or completed order.' using errcode = '22023';
  end if;
  item_inventory_key := private.marketplace_private_offer_inventory_key(
    p_seller_id, p_produce_name, p_listing_type, p_weight, p_unit,
    p_smallest_package_weight, p_largest_package_weight, p_package_weight_unit,
    p_color, p_shape, p_quality, p_country, p_region, p_district
  );
  if exists (
    select 1 from public.marketplace_order_items
    where seller_id = p_seller_id
      and private_inventory_key = item_inventory_key
      and status in ('awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped', 'delivered', 'disputed', 'payout_due', 'payout_paid', 'refund_due')
  ) then
    raise exception 'This produce is already reserved by an active order.' using errcode = '22023';
  end if;

  if p_thread_id is null then
    insert into public.marketplace_private_offer_threads (request_id, buyer_id, seller_id)
    values (request_row.id, request_row.website_user_id, p_seller_id)
    on conflict (request_id, seller_id) do nothing;
    select * into selected_thread
    from public.marketplace_private_offer_threads
    where request_id = p_request_id and seller_id = p_seller_id
    for update;
  else
    select * into selected_thread
    from public.marketplace_private_offer_threads
    where id = p_thread_id and request_id = p_request_id and seller_id = p_seller_id
    for update;
    if not found then raise exception 'Private offer thread not found.' using errcode = 'P0002'; end if;
  end if;

  if selected_thread.buyer_id <> request_row.website_user_id then
    raise exception 'This offer thread does not match the buyer request.' using errcode = '22023';
  end if;
  if selected_thread.state <> 'open' then
    raise exception 'This offer thread is no longer accepting offers.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.marketplace_private_offers
    where thread_id = selected_thread.id and status not in ('declined', 'closed')
  ) then
    raise exception 'Wait for the buyer to decline the current offer before sending another.' using errcode = '22023';
  end if;
  if selected_thread.attempt_count >= 3 then
    update public.marketplace_private_offer_threads set state = 'closed' where id = selected_thread.id;
    raise exception 'You have used all three offers for this buyer request.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.marketplace_settings as settings
    where settings.id = true
      and (p_currency <> 'USD' or settings.usd_enabled = true)
  ) then
    raise exception 'This offer currency is currently disabled.' using errcode = '22023';
  end if;
  select settings.listing_fee_rate into fee_rate
  from public.marketplace_settings as settings
  where settings.id = true;
  if fee_rate is null then raise exception 'Marketplace fee settings are unavailable.' using errcode = '55000'; end if;

  rounded_seller_amount := case when p_currency = 'TZS' then round(p_seller_amount) else round(p_seller_amount, 2) end;
  fee_amount := case when p_currency = 'TZS' then round(rounded_seller_amount * fee_rate) else round(rounded_seller_amount * fee_rate, 2) end;
  buyer_total := rounded_seller_amount + fee_amount;

  update public.marketplace_private_offer_threads
  set attempt_count = attempt_count + 1, updated_at = now()
  where id = selected_thread.id
  returning * into selected_thread;

  insert into public.marketplace_private_offers (
    thread_id, attempt_number, produce_name, listing_type, weight, unit,
    smallest_package_weight, largest_package_weight, package_weight_unit, color, shape, quality, image_path,
    country, region, district, inventory_key, seller_amount, platform_fee_rate, platform_fee_amount, total_price, currency
  ) values (
    selected_thread.id, selected_thread.attempt_count, trim(p_produce_name), p_listing_type, p_weight, p_unit,
    p_smallest_package_weight, p_largest_package_weight, p_package_weight_unit, trim(p_color), p_shape, trim(p_quality),
    p_image_path, trim(p_country), trim(p_region), trim(p_district), item_inventory_key, rounded_seller_amount, fee_rate, fee_amount, buyer_total, p_currency
  )
  returning id into new_offer_id;
  return new_offer_id;
end;
$send_marketplace_private_offer$;

update public.user_guide_content
set english_content = replace(
      replace(
        english_content,
        'To create an account, enter your first name, surname, email, phone number, 20-digit Tanzania NIDA NIN, country, region, district, street address, and a password of at least 8 characters. Your username will be emailed to you.',
        'For Individual Trader and Farmer/Producer accounts, enter your first name, surname, email, phone number, 20-digit Tanzania NIDA NIN, country, region, district, street address, and a password of at least 8 characters. Company accounts collect company details, representative details, contact information, location, and a password. Your username will be emailed to you.' || E'\n\nChoose an **Individual Trader**, **Farmer/Producer**, or **Company** account. Individual Trader accounts are for individuals who buy and resell produce and need an approved trader licence. Farmer/Producer accounts are for farmers selling produce they grow and do not need a licence for seller features. Company accounts register company details and need an approved business licence. Personal accounts still require a NIN. All account types use the same username and sign-in process.'
      ),
      'Before listing produce or sending private offers, upload an approved produce trader or broker licence in your account.',
      'Individual Trader accounts need an approved trader licence, while Company accounts need an approved business licence, before listing produce or sending private offers. Farmer/Producer accounts do not require a licence for these seller features. An active account subscription is still required where applicable.'
    ),
    swahili_content = replace(
      replace(
        swahili_content,
        'Ili kufungua akaunti, jaza jina la kwanza, jina la ukoo, barua pepe, namba ya simu, NIN ya Tanzania yenye tarakimu 20, nchi, mkoa, wilaya, anwani ya mtaa, na nenosiri lenye angalau herufi/tarakimu 8. Jina lako la mtumiaji litatumwa kwa barua pepe.',
        'Kwa akaunti za Individual Trader na Farmer/Producer, jaza jina la kwanza, jina la ukoo, barua pepe, namba ya simu, NIN ya Tanzania yenye tarakimu 20, nchi, mkoa, wilaya, anwani ya mtaa, na nenosiri lenye angalau herufi/tarakimu 8. Akaunti za Company hujaza maelezo ya kampuni, mwakilishi, mawasiliano, eneo na nenosiri. Jina lako la mtumiaji litatumwa kwa barua pepe.' || E'\n\nChagua akaunti ya **Individual Trader**, **Farmer/Producer**, au **Company**. Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao aliyolima na haihitaji leseni kwa huduma za muuzaji. Akaunti ya Company husajili maelezo ya kampuni na inahitaji leseni ya biashara iliyoidhinishwa. Akaunti binafsi bado zinahitaji NIN. Aina zote za akaunti hutumia jina lilelile la mtumiaji na njia ileile ya kuingia.'
      ),
      'Kabla ya kutangaza mazao au kutuma ofa za faragha, pakia leseni iliyoidhinishwa ya mfanyabiashara au dalali wa mazao kwenye akaunti yako.',
      'Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, kabla ya kutangaza mazao au kutuma ofa za faragha. Akaunti za Farmer/Producer hazihitaji leseni kwa huduma hizi za muuzaji. Usajili unaoendelea bado unahitajika pale inapohusika.'
    ),
    english_faq_content = replace(
      english_faq_content,
      'Yes. One account can be used for both. Seller features require an approved produce trader or broker licence.',
      'Yes. Any account type can buy, and one account can be used for buying and selling.' || E'\n\n### What account types are available?\nIndividual Trader is for people who buy and resell produce; Company is for businesses; Farmer/Producer is for farmers selling what they grow.\n\n### Do Farmer/Producer accounts need a business licence?\nNo. Farmer/Producer accounts are exempt from the seller-licence requirement. Individual Trader accounts need an approved trader licence, and Company accounts need an approved business licence, for seller features.'
    ),
    swahili_faq_content = replace(
      swahili_faq_content,
      'Ndiyo. Akaunti moja inaweza kutumika kwa yote mawili. Huduma za muuzaji zinahitaji leseni iliyoidhinishwa kulingana na aina ya akaunti.',
      'Ndiyo. Aina yoyote ya akaunti inaweza kununua, na akaunti moja inaweza kutumika kununua na kuuza.' || E'\n\n### Ni aina gani za akaunti zinazopatikana?\nIndividual Trader ni kwa watu wanaonunua na kuuza tena mazao; Company ni kwa biashara; Farmer/Producer ni kwa wakulima wanaouza mazao wanayolima.\n\n### Je, akaunti za Farmer/Producer zinahitaji leseni ya biashara?\nHapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, ili kutumia huduma za muuzaji.'
    )
where id = 1;

notify pgrst, 'reload schema';

commit;
