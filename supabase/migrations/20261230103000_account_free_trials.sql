begin;

alter table public.marketplace_settings
  add column if not exists subscription_trials_disabled boolean not null default false,
  add column if not exists subscription_trial_days integer not null default 14
    check (subscription_trial_days between 7 and 28);
insert into public.marketplace_settings (id)
values (true)
on conflict (id) do nothing;

alter table public.website_accounts
  add column if not exists subscription_trial_started_at timestamptz,
  add column if not exists subscription_trial_expires_at timestamptz,
  add column if not exists subscription_trial_days integer
    check (subscription_trial_days between 7 and 28),
  add column if not exists subscription_trial_reminder_claimed_at timestamptz,
  add column if not exists subscription_trial_reminder_sent_at timestamptz;

create index if not exists website_accounts_trial_reminder_due_idx
  on public.website_accounts (subscription_trial_expires_at)
  where subscription_trial_started_at is not null
    and subscription_trial_reminder_sent_at is null;

create or replace function private.snapshot_website_account_trial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $snapshot_account_trial$
declare
  trial_disabled boolean;
  trial_days integer;
begin
  select subscription_trials_disabled, subscription_trial_days
    into trial_disabled, trial_days
  from public.marketplace_settings
  where id = true;

  if found and not trial_disabled then
    new.subscription_trial_started_at := now();
    new.subscription_trial_days := trial_days;
    new.subscription_trial_expires_at := new.subscription_trial_started_at + make_interval(days => trial_days);
  else
    new.subscription_trial_started_at := null;
    new.subscription_trial_days := null;
    new.subscription_trial_expires_at := null;
  end if;
  new.subscription_trial_reminder_claimed_at := null;
  new.subscription_trial_reminder_sent_at := null;
  return new;
end;
$snapshot_account_trial$;

revoke all on function private.snapshot_website_account_trial() from public, anon, authenticated;
grant execute on function private.snapshot_website_account_trial() to service_role;

drop trigger if exists snapshot_website_account_trial on public.website_accounts;
create trigger snapshot_website_account_trial
before insert on public.website_accounts
for each row execute function private.snapshot_website_account_trial();

create or replace function private.is_website_account_active(p_website_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $is_account_active$
  select p_website_user_id is null or exists (
    select 1
    from public.website_accounts as account
    where account.id = p_website_user_id
      and account.is_active = true
      and (
        exists (
          select 1 from public.account_subscriptions as subscription
          where subscription.website_user_id = p_website_user_id
            and subscription.status = 'active'
            and subscription.starts_at <= now()
            and subscription.expires_at > now()
        )
        or (
          account.subscription_trial_started_at <= now()
          and account.subscription_trial_expires_at > now()
        )
      )
  );
$is_account_active$;

revoke all on function private.is_website_account_active(uuid) from public, anon, authenticated;
grant execute on function private.is_website_account_active(uuid) to anon, authenticated;

create or replace function public.review_website_subscription(
  p_subscription_id uuid,
  p_admin_id uuid,
  p_approved boolean,
  p_review_note text
)
returns public.account_subscriptions
language plpgsql
security definer
set search_path = ''
as $review_subscription$
declare
  requested_website_user_id uuid;
  requested_subscription public.account_subscriptions%rowtype;
  current_subscription public.account_subscriptions%rowtype;
  approved_subscription public.account_subscriptions%rowtype;
  subscription_start timestamptz;
  trial_started_at timestamptz;
  trial_expires_at timestamptz;
begin
  if not exists (select 1 from public.profiles where id = p_admin_id and role = 'admin')
    and not public.staff_has_permission(p_admin_id, 'subscription_payment_confirmations') then
    raise exception 'Active subscription payment confirmation access is required' using errcode = '42501';
  end if;

  if not p_approved and char_length(trim(coalesce(p_review_note, ''))) = 0 then
    raise exception 'Provide a reason when rejecting a subscription payment' using errcode = '22023';
  end if;
  if char_length(coalesce(p_review_note, '')) > 500 then
    raise exception 'Review notes must be 500 characters or fewer' using errcode = '22023';
  end if;

  select website_user_id into requested_website_user_id
  from public.account_subscriptions
  where id = p_subscription_id and status = 'pending';
  if not found then
    raise exception 'Pending subscription request not found' using errcode = 'P0002';
  end if;

  perform 1 from public.website_accounts
  where id = requested_website_user_id and is_active = true
  for update;
  if not found then
    raise exception 'Website account is not active' using errcode = '22023';
  end if;
  select subscription_trial_started_at, subscription_trial_expires_at
    into trial_started_at, trial_expires_at
  from public.website_accounts
  where id = requested_website_user_id;

  select * into requested_subscription
  from public.account_subscriptions
  where id = p_subscription_id and status = 'pending'
  for update;
  if not found then
    raise exception 'Pending subscription request not found' using errcode = 'P0002';
  end if;

  if not p_approved then
    update public.account_subscriptions
    set status = 'rejected',
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        review_note = trim(p_review_note)
    where id = requested_subscription.id
    returning * into approved_subscription;
    return approved_subscription;
  end if;

  select * into current_subscription
  from public.account_subscriptions
  where website_user_id = requested_subscription.website_user_id
    and status = 'active'
    and expires_at > now()
  order by expires_at desc
  limit 1
  for update;

  if found then
    raise exception 'The account already has an active or scheduled subscription. This request cannot be approved until it expires.'
      using errcode = '22023';
  end if;

  subscription_start := case
    when trial_started_at <= now() and trial_expires_at > now() then trial_expires_at
    else now()
  end;

  update public.account_subscriptions
  set status = 'active',
      starts_at = subscription_start,
      expires_at = (
        (subscription_start at time zone 'Africa/Dar_es_Salaam')
        + make_interval(months => requested_subscription.months)
        - interval '1 day'
      ) at time zone 'Africa/Dar_es_Salaam',
      paid_at = now(),
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_note = null
  where id = requested_subscription.id
  returning * into approved_subscription;

  return approved_subscription;
end;
$review_subscription$;

revoke all on function public.review_website_subscription(uuid, uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.review_website_subscription(uuid, uuid, boolean, text)
  to service_role;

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

  if not private.is_website_account_active(p_seller_id) then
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

revoke all on function public.send_marketplace_private_offer(uuid, bigint, uuid, text, text, numeric, text, numeric, numeric, text, text, text, text, text, text, text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.send_marketplace_private_offer(uuid, bigint, uuid, text, text, numeric, text, numeric, numeric, text, text, text, text, text, text, text, text, numeric, text)
  to service_role;

create table if not exists public.email_template_translations (
  template_key text primary key,
  swahili_subject text not null check (char_length(btrim(swahili_subject)) between 1 and 2000),
  swahili_body text not null check (char_length(btrim(swahili_body)) between 1 and 30000),
  updated_at timestamptz not null default now()
);

alter table public.email_template_translations enable row level security;
revoke all on public.email_template_translations from public, anon, authenticated;
grant all on public.email_template_translations to service_role;

insert into public.email_template_translations (template_key, swahili_subject, swahili_body)
values (
  'website_account_trial_expiring',
  'Jaribio lako la bure la Mazaomarket linaisha hivi karibuni',
  E'Hujambo {{greetingName}},\n\nJaribio lako la bure limepangwa kuisha tarehe {{trialEnd}} saa za Tanzania. Jaribio linatimiza sharti la usajili pekee; masharti ya akaunti, leseni, idhini na mengine ya soko bado yanatumika.\n\nBaada ya jaribio kuisha, utahitaji mpango wa kulipia ulio hai ili kuendelea na shughuli zinazohitaji usajili za kununua na kuuza. Ili kuepuka kukatizwa, ikiwa bado hujaomba mpango, ingia na ufungue Wasifu Wangu > Usajili. Chagua mpango, lipa kwa kutumia maelezo ya akaunti yaliyoonyeshwa hapo, na uwasilishe maelezo ya malipo kwa uthibitisho wa msimamizi. Ikiwa tayari umewasilisha malipo, hakikisha msimamizi ameyathibitisha.\n\nMalipo yakithibitishwa kabla ya jaribio kuisha, mpango wako wa kulipia utaanza jaribio litakapoisha. Yakithibitishwa baadaye, ufikiaji wa usajili utaanza tena baada ya uthibitisho.\n\nMazaomarket'
)
on conflict (template_key) do update
set swahili_subject = excluded.swahili_subject,
    swahili_body = excluded.swahili_body,
    updated_at = now();

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('An active subscription is required for your approved listings and buying requests to appear on the market, to add products to your cart, and to check out. An active free trial temporarily covers subscription checks only; all account, licence, approval, and other requirements remain. Paid plans begin when an administrator confirms payment, or at your trial end if confirmed during the trial.', 'Usajili unaoendelea unahitajika ili matangazo yako yaliyoidhinishwa na maombi ya ununuzi yaonekane sokoni, kuongeza bidhaa kwenye kikapu na kukamilisha malipo. Jaribio la bure lililo hai linatimiza masharti ya usajili kwa muda pekee; masharti yote ya akaunti, leseni, idhini na mengine bado yanatumika. Mipango ya kulipia huanza msimamizi anapothibitisha malipo, au jaribio lako linapoisha ikiwa yatathibitishwa wakati wa jaribio.'),
  ('Free trial active · {{value1}} days', 'Jaribio la bure linaendelea · siku {{value1}}'),
  ('Free trial ended · {{value1}} days', 'Jaribio la bure limeisha · siku {{value1}}'),
  ('Started {{value1}} Tanzania time · Ends {{value2}} Tanzania time', 'Lilianza {{value1}} saa za Tanzania · Linaisha {{value2}} saa za Tanzania'),
  ('The trial covers subscription checks only. Account status, licences, approvals, and other requirements still apply.', 'Jaribio linatimiza masharti ya usajili pekee. Hali ya akaunti, leseni, idhini na masharti mengine bado yanatumika.'),
  ('Your free trial continues until {{value1}} Tanzania time. Paid {{value2}}.', 'Jaribio lako la bure linaendelea hadi {{value1}} saa za Tanzania. Umelipia {{value2}}.'),
  ('If confirmed before your trial ends, the paid plan starts when the trial ends. If confirmed later, it starts after confirmation.', 'Malipo yakithibitishwa kabla ya jaribio lako kuisha, mpango wa kulipia utaanza jaribio litakapoisha. Yakithibitishwa baadaye, utaanza baada ya uthibitisho.'),
  ('Subscription requested. Your trial continues until it ends; if payment is confirmed before then, your paid plan starts at that time.', 'Ombi la usajili limetumwa. Jaribio lako litaendelea hadi liishe; malipo yakithibitishwa kabla ya hapo, mpango wako wa kulipia utaanza wakati huo.');

commit;
