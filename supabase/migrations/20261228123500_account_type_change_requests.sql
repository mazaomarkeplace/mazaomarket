begin;

create table if not exists public.website_account_type_change_requests (
  id uuid primary key default gen_random_uuid(),
  website_user_id uuid not null references public.website_accounts (id) on delete cascade,
  current_account_type text not null check (current_account_type in ('individual_trader', 'farmer_producer', 'company')),
  requested_account_type text not null check (requested_account_type in ('individual_trader', 'farmer_producer', 'company')),
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  requested_display_name text,
  requested_middle_name text,
  requested_sex text,
  requested_nin text,
  requested_company_name text,
  requested_company_registration_number text,
  requested_company_representative_name text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  review_message text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (requested_account_type <> current_account_type),
  check (requested_middle_name is null or char_length(btrim(requested_middle_name)) between 1 and 100),
  check (requested_sex is null or requested_sex in ('male', 'female', 'prefer_not_to_say')),
  check (requested_nin is null or requested_nin ~ '^[0-9]{20}$'),
  check (requested_company_name is null or char_length(btrim(requested_company_name)) between 1 and 160),
  check (requested_company_registration_number is null or char_length(btrim(requested_company_registration_number)) between 1 and 100),
  check (requested_company_representative_name is null or char_length(btrim(requested_company_representative_name)) between 1 and 120),
  check (
    (requested_account_type = 'company'
      and requested_company_name is not null
      and requested_company_registration_number is not null
      and requested_company_representative_name is not null
      and requested_display_name is null
      and requested_sex is null
      and requested_nin is null)
    or
    (requested_account_type <> 'company'
      and requested_company_name is null
      and requested_company_registration_number is null
      and requested_company_representative_name is null
      and char_length(btrim(coalesce(requested_display_name, ''))) between 1 and 300
      and requested_sex is not null
      and requested_sex in ('male', 'female', 'prefer_not_to_say')
      and requested_nin is not null
      and requested_nin ~ '^[0-9]{20}$')
  )
);

create index if not exists website_account_type_change_requests_user_created_idx
  on public.website_account_type_change_requests (website_user_id, created_at desc);
create unique index if not exists website_account_type_change_requests_one_pending_per_user_idx
  on public.website_account_type_change_requests (website_user_id)
  where status = 'pending';

alter table public.website_account_type_change_requests enable row level security;
revoke all on public.website_account_type_change_requests from anon, authenticated;
grant all on public.website_account_type_change_requests to service_role;

create or replace function public.review_website_account_type_change_request(
  p_request_id uuid,
  p_reviewer_id uuid,
  p_approved boolean,
  p_review_message text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $review_website_account_type_change_request$
declare
  request_row public.website_account_type_change_requests%rowtype;
  account_row public.website_accounts%rowtype;
begin
  if p_approved is null or not exists (
    select 1
    from public.profiles as reviewer
    where reviewer.id = p_reviewer_id
      and reviewer.role = 'admin'
  ) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if not p_approved and char_length(btrim(coalesce(p_review_message, ''))) not between 1 and 1000 then
    raise exception 'Enter a rejection reason of 1 to 1000 characters.' using errcode = '22023';
  end if;

  select * into request_row
  from public.website_account_type_change_requests
  where id = p_request_id and status = 'pending'
  for update;
  if not found then
    raise exception 'This account type change request is no longer pending.' using errcode = 'P0002';
  end if;

  select * into account_row
  from public.website_accounts
  where id = request_row.website_user_id
  for update;
  if not found then
    raise exception 'The account for this request no longer exists.' using errcode = 'P0002';
  end if;
  if account_row.account_type <> request_row.current_account_type then
    raise exception 'The account type changed after this request was submitted. Refresh the account before reviewing it.' using errcode = '22023';
  end if;

  if not p_approved then
    update public.website_account_type_change_requests
    set status = 'rejected',
        review_message = btrim(p_review_message),
        reviewed_by = p_reviewer_id,
        reviewed_at = now()
    where id = request_row.id;
    return jsonb_build_object('request_id', request_row.id, 'status', 'rejected');
  end if;

  if request_row.requested_account_type = 'farmer_producer' then
    if exists (
      select 1 from public.marketplace_cart_items as cart_item
      where cart_item.buyer_id = account_row.id
    ) then
      raise exception 'Remove cart items before changing to Farmer/Producer; that account type cannot buy listings.' using errcode = '22023';
    end if;
    if exists (
      select 1
      from public.marketplace_private_offer_threads as offer_thread
      join public.buy_requests as request on request.id = offer_thread.request_id
      where request.website_user_id = account_row.id
        and request.is_active = true
        and offer_thread.state = 'open'
    ) then
      raise exception 'Resolve open private offers for your buyer requests before approving this type change.' using errcode = '22023';
    end if;
  end if;

  if request_row.requested_account_type = 'company' then
    update public.website_accounts
    set account_type = 'company',
        display_name = request_row.requested_company_name,
        company_name = request_row.requested_company_name,
        company_registration_number = request_row.requested_company_registration_number,
        company_representative_name = request_row.requested_company_representative_name,
        nin = null,
        middle_name = null,
        sex = null
    where id = account_row.id;
  else
    update public.website_accounts
    set account_type = request_row.requested_account_type,
        display_name = request_row.requested_display_name,
        middle_name = request_row.requested_middle_name,
        sex = request_row.requested_sex,
        nin = request_row.requested_nin,
        company_name = null,
        company_registration_number = null,
        company_representative_name = null
    where id = account_row.id;
  end if;

  update public.website_account_type_change_requests
  set status = 'approved',
      review_message = null,
      reviewed_by = p_reviewer_id,
      reviewed_at = now()
  where id = request_row.id;

  return jsonb_build_object(
    'request_id', request_row.id,
    'status', 'approved',
    'account_type', request_row.requested_account_type
  );
end;
$review_website_account_type_change_request$;

revoke all on function public.review_website_account_type_change_request(uuid, uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.review_website_account_type_change_request(uuid, uuid, boolean, text)
  to service_role;

create or replace function private.prevent_private_offers_for_farmer_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $prevent_private_offers_for_farmer_requests$
begin
  if exists (
    select 1
    from public.marketplace_private_offer_threads as offer_thread
    join public.buy_requests as request on request.id = offer_thread.request_id
    join public.website_accounts as account on account.id = request.website_user_id
    where offer_thread.id = new.thread_id
      and account.account_type = 'farmer_producer'
  ) then
    raise exception 'Farmer/Producer accounts cannot receive offers on buying requests.' using errcode = '42501';
  end if;
  return new;
end;
$prevent_private_offers_for_farmer_requests$;

revoke all on function private.prevent_private_offers_for_farmer_requests() from public, anon, authenticated;
drop trigger if exists prevent_private_offers_for_farmer_requests on public.marketplace_private_offers;
create trigger prevent_private_offers_for_farmer_requests
before insert on public.marketplace_private_offers
for each row execute function private.prevent_private_offers_for_farmer_requests();

create or replace function private.prevent_unlicensed_seller_marketplace_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $prevent_unlicensed_seller_marketplace_orders$
declare
  seller_account_type text;
begin
  select account.account_type into seller_account_type
  from public.website_accounts as account
  where account.id = new.seller_id
  for update;

  if not found or (
    seller_account_type <> 'farmer_producer'
    and not exists (
      select 1
      from public.website_account_certificates as certificate
      where certificate.website_user_id = new.seller_id
        and certificate.status = 'approved'
    )
  ) then
    raise exception 'This seller''s licence is no longer approved for marketplace sales.'
      using errcode = '42501';
  end if;
  return new;
end;
$prevent_unlicensed_seller_marketplace_orders$;

revoke all on function private.prevent_unlicensed_seller_marketplace_orders() from public, anon, authenticated;
drop trigger if exists prevent_unlicensed_seller_marketplace_orders on public.marketplace_order_items;
create trigger prevent_unlicensed_seller_marketplace_orders
before insert on public.marketplace_order_items
for each row execute function private.prevent_unlicensed_seller_marketplace_orders();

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
  and (
    listing.website_user_id is null
    or (
      private.is_website_account_active(listing.website_user_id)
      and (
        account.account_type = 'farmer_producer'
        or exists (
          select 1 from public.website_account_certificates as certificate
          where certificate.website_user_id = listing.website_user_id
            and certificate.status = 'approved'
        )
      )
    )
  );

drop view if exists public.market_listing_feed;

create view public.market_listing_feed
with (security_barrier = true)
as
select
  listing.id,
  listing.user_id,
  (listing.website_user_id is not null) as website_account_seller,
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
    select 1
    from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller,
  listing.available_weight,
  listing.minimum_purchase_weight,
  account.account_type,
  listing.minimum_purchase_unit,
  listing.estimated_delivery_days,
  listing.other_details,
  listing.website_user_id
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (
    listing.website_user_id is null
    or (
      private.is_website_account_active(listing.website_user_id)
      and (
        account.account_type = 'farmer_producer'
        or exists (
          select 1 from public.website_account_certificates as certificate
          where certificate.website_user_id = listing.website_user_id
            and certificate.status = 'approved'
        )
      )
    )
  );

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
  and (
    request.website_user_id is null
    or (
      private.is_website_account_active(request.website_user_id)
      and account.account_type <> 'farmer_producer'
    )
  );

grant select on public.marketplace_listings, public.market_listing_feed, public.marketplace_buy_requests
  to anon, authenticated;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Request account type change', 'Omba kubadilisha aina ya akaunti'),
  ('Request a change to your account type.', 'Omba kubadilisha aina ya akaunti yako.'),
  ('Your account and history stay the same. The change takes effect only after an administrator approves it.', 'Akaunti na historia yako vitabaki vilevile. Mabadiliko yataanza baada ya msimamizi kuyaidhinisha.'),
  ('Choose the account type you want to request.', 'Chagua aina ya akaunti unayoomba.'),
  ('New account type', 'Aina mpya ya akaunti'),
  ('Reason for change', 'Sababu ya mabadiliko'),
  ('Explain why you want to change your account type.', 'Eleza kwa nini unataka kubadilisha aina ya akaunti yako.'),
  ('Submit request', 'Tuma ombi'),
  ('Submitting request…', 'Inatuma ombi…'),
  ('Cancel request', 'Ghairi ombi'),
  ('Cancelling request…', 'Inaghairi ombi…'),
  ('Your account type change request is pending admin review.', 'Ombi lako la kubadilisha aina ya akaunti linasubiri kupitiwa na msimamizi.'),
  ('Your account type change request is invalid.', 'Ombi lako la kubadilisha aina ya akaunti si sahihi.'),
  ('The submitted account type change request is invalid.', 'Ombi lililotumwa la kubadilisha aina ya akaunti si sahihi.'),
  ('Your latest account type change request was approved.', 'Ombi lako la hivi karibuni la kubadilisha aina ya akaunti liliidhinishwa.'),
  ('Your latest account type change request was rejected.', 'Ombi lako la hivi karibuni la kubadilisha aina ya akaunti lilikataliwa.'),
  ('Admin response', 'Jibu la msimamizi'),
  ('Individual Trader accounts need an approved trader licence and Company accounts need an approved business licence for seller features. Farmer/Producer accounts are licence-exempt for seller features.', 'Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa ili kutumia huduma za muuzaji. Akaunti za Farmer/Producer hazihitaji leseni kwa huduma hizo.'),
  ('Farmer/Producer accounts cannot post buying requests. Their existing approved buying requests will be hidden while this account type is active.', 'Akaunti za Farmer/Producer haziwezi kutuma maombi ya kununua. Maombi yao ya ununuzi yaliyoidhinishwa yatafichwa wakati aina hii ya akaunti inatumika.'),
  ('Account type change request', 'Ombi la kubadilisha aina ya akaunti'),
  ('Current account type', 'Aina ya sasa ya akaunti'),
  ('Requested account type', 'Aina ya akaunti inayoombwa'),
  ('Requested company details', 'Taarifa za kampuni zilizoombwa'),
  ('Requested personal details', 'Taarifa binafsi zilizoombwa'),
  ('Company name:', 'Jina la kampuni:'),
  ('Registration number:', 'Namba ya usajili:'),
  ('Representative:', 'Mwakilishi:'),
  ('Account name:', 'Jina la akaunti:'),
  ('Sex:', 'Jinsia:'),
  ('NIN:', 'NIN:'),
  ('Approve account type change', 'Idhinisha mabadiliko ya aina ya akaunti'),
  ('Reject request', 'Kataa ombi'),
  ('Rejection reason (required)', 'Sababu ya kukataa (inahitajika)'),
  ('Approving…', 'Inaidhinisha…'),
  ('Rejecting…', 'Inakataa…'),
  ('Account type change approved.', 'Mabadiliko ya aina ya akaunti yameidhinishwa.'),
  ('Account type change request rejected.', 'Ombi la kubadilisha aina ya akaunti limekataliwa.'),
  ('Remove cart items before changing to Farmer/Producer; that account type cannot buy listings.', 'Ondoa bidhaa kwenye kikapu kabla ya kubadili kwenda Farmer/Producer; aina hiyo ya akaunti haiwezi kununua matangazo.'),
  ('Resolve open private offers for your buyer requests before approving this type change.', 'Maliza ofa binafsi zilizo wazi za maombi yako ya ununuzi kabla ya kuidhinisha mabadiliko haya ya aina ya akaunti.'),
  ('Choose an account type different from your current type.', 'Chagua aina ya akaunti tofauti na aina yako ya sasa.'),
  ('Could not load your account type change request.', 'Haikuweza kupakia ombi lako la kubadilisha aina ya akaunti.'),
  ('Could not submit your account type change request.', 'Haikuweza kutuma ombi lako la kubadilisha aina ya akaunti.'),
  ('Could not cancel your account type change request.', 'Haikuweza kughairi ombi lako la kubadilisha aina ya akaunti.'),
  ('There is no pending account type change request to cancel.', 'Hakuna ombi la kubadilisha aina ya akaunti linalosubiri kughairiwa.'),
  ('Could not review the account type change request.', 'Haikuweza kupitia ombi la kubadilisha aina ya akaunti.'),
  ('Loading your latest request…', 'Inapakia ombi lako la hivi karibuni…'),
  ('Your latest account type change request was cancelled.', 'Ombi lako la hivi karibuni la kubadilisha aina ya akaunti lilighairiwa.'),
  ('Admin response:', 'Jibu la msimamizi:'),
  ('Reason:', 'Sababu:'),
  ('Current account type:', 'Aina ya sasa ya akaunti:'),
  ('Requested account type:', 'Aina ya akaunti inayoombwa:'),
  ('Reason for change:', 'Sababu ya mabadiliko:'),
  ('Pending review', 'Linasubiri kupitiwa'),
  ('Type change pending', 'Mabadiliko ya aina yanasubiri'),
  ('Company details', 'Taarifa za kampuni'),
  ('Invalid account type change review.', 'Taarifa za kupitia ombi la kubadilisha aina ya akaunti si sahihi.'),
  ('Enter valid account type change review details.', 'Weka taarifa sahihi za kupitia ombi la kubadilisha aina ya akaunti.'),
  ('Enter a reason for changing your account type, up to 1000 characters.', 'Weka sababu ya kubadilisha aina ya akaunti, yenye hadi herufi 1000.'),
  ('Enter a rejection reason of 1 to 1000 characters.', 'Weka sababu ya kukataa yenye herufi 1 hadi 1000.'),
  ('Enter your company name, registration number, and representative name.', 'Weka jina la kampuni, namba ya usajili, na jina la mwakilishi.'),
  ('Enter your first name, surname, sex, and 20-digit Tanzania NIN.', 'Weka jina lako la kwanza, ukoo, jinsia, na NIN ya Tanzania yenye tarakimu 20.'),
  ('Choose a valid account type.', 'Chagua aina sahihi ya akaunti.'),
  ('Your account could not be found.', 'Akaunti yako haikupatikana.'),
  ('Your current account type is unavailable.', 'Aina ya sasa ya akaunti yako haipatikani.'),
  ('An active account is required to request an account type change.', 'Akaunti iliyo hai inahitajika ili kuomba kubadilisha aina ya akaunti.'),
  ('Complete your personal account details before requesting this change.', 'Kamilisha taarifa zako binafsi za akaunti kabla ya kuomba mabadiliko haya.'),
  ('Sign in to view your account type change request.', 'Ingia ili kuona ombi lako la kubadilisha aina ya akaunti.'),
  ('Sign in again before submitting your request.', 'Ingia tena kabla ya kutuma ombi lako.'),
  ('Sign in again before cancelling your request.', 'Ingia tena kabla ya kughairi ombi lako.'),
  ('Add a rejection reason before rejecting this request.', 'Weka sababu ya kukataa kabla ya kukataa ombi hili.'),
  ('Approve this account type change? Seller permissions will follow the new type, and licence approval remains a separate requirement.', 'Uidhinishe mabadiliko haya ya aina ya akaunti? Ruhusa za kuuza zitafuata aina mpya, na idhini ya leseni itaendelea kuwa hitaji tofauti.'),
  ('This account type change request is no longer pending.', 'Ombi hili la kubadilisha aina ya akaunti halisubiri tena kupitiwa.'),
  ('The account for this request no longer exists.', 'Akaunti ya ombi hili haipo tena.'),
  ('The account type changed after this request was submitted. Refresh the account before reviewing it.', 'Aina ya akaunti ilibadilika baada ya ombi hili kutumwa. Onyesha upya akaunti kabla ya kulipitia.'),
  ('This seller''s licence is no longer approved for marketplace sales.', 'Leseni ya muuzaji huyu haijaidhinishwa tena kwa mauzo ya sokoni.'),
  ('Enter valid account type change details.', 'Weka taarifa sahihi za ombi la kubadilisha aina ya akaunti.'),
  ('Check the company details and try again.', 'Kagua taarifa za kampuni kisha ujaribu tena.'),
  ('Check your personal details and try again.', 'Kagua taarifa zako binafsi kisha ujaribu tena.'),
  ('That company registration number is already assigned to another company account.', 'Namba hiyo ya usajili tayari imetumika kwenye akaunti nyingine ya kampuni.'),
  ('An account type change request is already pending.', 'Ombi la kubadilisha aina ya akaunti linasubiri kupitiwa.')
on conflict (lower(btrim(english_phrase)))
do nothing;

notify pgrst, 'reload schema';

commit;
