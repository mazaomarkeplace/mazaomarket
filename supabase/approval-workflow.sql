create schema if not exists private;

create table if not exists public.marketplace_settings (
  id boolean primary key default true check (id),
  usd_enabled boolean not null default true,
  listing_fee_rate numeric(5, 4) not null default 0.05 check (listing_fee_rate between 0 and 1),
  listing_fee_updated_at timestamptz not null default now(),
  listing_fee_updated_by uuid references public.profiles (id) on delete set null,
  subscription_trials_disabled boolean not null default false,
  subscription_trial_days integer not null default 14 check (subscription_trial_days between 7 and 28),
  updated_at timestamptz not null default now()
);
alter table public.marketplace_settings
  add column if not exists subscription_trials_disabled boolean not null default false,
  add column if not exists subscription_trial_days integer not null default 14 check (subscription_trial_days between 7 and 28);
insert into public.marketplace_settings (id, usd_enabled)
values (true, true)
on conflict (id) do nothing;

create table if not exists public.website_accounts (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  username text not null unique check (username ~ '^MZ-[0-9]{4}$'),
  email text not null unique,
  phone text,
  account_type text not null default 'individual_trader' check (account_type in ('individual_trader', 'farmer_producer', 'company')),
  middle_name text,
  sex text,
  company_name text,
  company_registration_number text,
  company_representative_name text,
  password_hash text not null,
  is_active boolean not null default true,
  subscription_trial_started_at timestamptz,
  subscription_trial_expires_at timestamptz,
  subscription_trial_days integer check (subscription_trial_days between 7 and 28),
  subscription_trial_reminder_claimed_at timestamptz,
  subscription_trial_reminder_sent_at timestamptz,
  created_at timestamptz default now() not null
);

alter table public.website_accounts
  add column if not exists account_type text not null default 'individual_trader',
  add column if not exists middle_name text,
  add column if not exists sex text,
  add column if not exists is_active boolean not null default true,
  add column if not exists subscription_trial_started_at timestamptz,
  add column if not exists subscription_trial_expires_at timestamptz,
  add column if not exists subscription_trial_days integer check (subscription_trial_days between 7 and 28),
  add column if not exists subscription_trial_reminder_claimed_at timestamptz,
  add column if not exists subscription_trial_reminder_sent_at timestamptz;

alter table public.website_accounts
  alter column account_type set default 'individual_trader',
  drop constraint if exists website_accounts_account_type_check;

update public.website_accounts
set account_type = 'individual_trader'
where account_type = 'individual';

alter table public.website_accounts
  add constraint website_accounts_account_type_check
  check (account_type in ('individual_trader', 'farmer_producer', 'company'));

alter table public.website_accounts
  drop constraint if exists website_accounts_middle_name_check,
  drop constraint if exists website_accounts_sex_check,
  drop constraint if exists website_accounts_company_personal_details_check;

alter table public.website_accounts
  add constraint website_accounts_middle_name_check
    check (middle_name is null or char_length(btrim(middle_name)) between 1 and 100),
  add constraint website_accounts_sex_check
    check (sex is null or sex in ('male', 'female', 'prefer_not_to_say')),
  add constraint website_accounts_company_personal_details_check
    check (account_type <> 'company' or (middle_name is null and sex is null));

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

drop trigger if exists snapshot_website_account_trial on public.website_accounts;
create trigger snapshot_website_account_trial
before insert on public.website_accounts
for each row execute function private.snapshot_website_account_trial();

create table if not exists public.website_account_drafts (
  website_user_id uuid not null references public.website_accounts (id) on delete cascade,
  kind text not null check (kind in ('seller', 'buyer')),
  payload jsonb not null default '{}'::jsonb,
  image_path text,
  updated_at timestamptz not null default now(),
  primary key (website_user_id, kind)
);

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  months integer not null unique check (months between 1 and 120),
  price_tzs numeric(14, 2) not null check (price_tzs > 0),
  price_usd numeric(14, 2) not null check (price_usd > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.account_subscriptions (
  id uuid primary key default gen_random_uuid(),
  website_user_id uuid not null references public.website_accounts (id) on delete cascade,
  plan_id uuid references public.subscription_plans (id) on delete set null,
  months integer not null check (months between 1 and 120),
  currency text not null check (currency in ('TZS', 'USD')),
  amount numeric(14, 2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'rejected')),
  requested_at timestamptz not null default now(),
  starts_at timestamptz,
  expires_at timestamptz,
  paid_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  check (
    (status = 'active' and starts_at is not null and expires_at is not null and paid_at is not null)
    or (status <> 'active')
  )
);
create index if not exists account_subscriptions_user_requested_idx
  on public.account_subscriptions (website_user_id, requested_at desc);
create unique index if not exists account_subscriptions_one_pending_per_user_idx
  on public.account_subscriptions (website_user_id) where status = 'pending';

alter table public.profiles
  add column if not exists email text,
  add column if not exists role text not null default 'user';

update public.profiles as profile
set email = auth_user.email
from auth.users as auth_user
where profile.id = auth_user.id and profile.email is null;

create unique index if not exists profiles_email_unique
  on public.profiles (email) where email is not null;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'admin'));

alter table public.listings
  alter column user_id drop not null,
  add column if not exists website_user_id uuid references public.website_accounts (id) on delete cascade,
  add column if not exists image_path text,
  add column if not exists listing_type text not null default 'single',
  add column if not exists smallest_package_weight numeric,
  add column if not exists largest_package_weight numeric,
  add column if not exists package_weight_unit text,
  add column if not exists seller_price numeric,
  add column if not exists platform_fee_rate numeric not null default 0,
  add column if not exists platform_fee_amount numeric not null default 0,
  add column if not exists status text not null default 'pending',
  add column if not exists other_details text,
  add column if not exists estimated_delivery_days smallint not null default 1,
  add column if not exists review_message text,
  add column if not exists reviewed_by uuid references public.profiles (id),
  add column if not exists reviewed_at timestamptz;
alter table public.listings drop constraint if exists listings_estimated_delivery_days_check;
alter table public.listings add constraint listings_estimated_delivery_days_check
  check (estimated_delivery_days in (1, 2, 3));
update public.listings set seller_price = price where seller_price is null;
alter table public.listings alter column seller_price set not null;
alter table public.listings drop constraint if exists listings_unit_check;
alter table public.listings add constraint listings_unit_check check (unit in ('kg', 'tons', 'bags'));
alter table public.listings drop constraint if exists listings_listing_type_check;
alter table public.listings add constraint listings_listing_type_check check (listing_type in ('single', 'batch'));
alter table public.listings drop constraint if exists listings_price_breakdown_check;
alter table public.listings add constraint listings_price_breakdown_check check (
  seller_price > 0 and platform_fee_rate between 0 and 1 and platform_fee_amount >= 0
  and price = seller_price + platform_fee_amount
);
alter table public.listings drop constraint if exists listings_package_weight_unit_check;
alter table public.listings add constraint listings_package_weight_unit_check check (package_weight_unit is null or package_weight_unit = 'kg');
alter table public.listings drop constraint if exists listings_batch_weights_check;
alter table public.listings add constraint listings_batch_weights_check check (
  (listing_type = 'single' and smallest_package_weight is null and largest_package_weight is null and package_weight_unit is null)
  or
  (listing_type = 'batch'
    and smallest_package_weight is not null
    and largest_package_weight is not null
    and smallest_package_weight > 0
    and largest_package_weight >= smallest_package_weight
    and package_weight_unit is not null
    and (unit = 'bags' or largest_package_weight <= weight * case unit when 'tons' then 1000 else 1 end))
);
alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings add constraint listings_status_check check (status in ('pending', 'approved', 'rejected'));

alter table public.buy_requests
  alter column user_id drop not null,
  add column if not exists website_user_id uuid references public.website_accounts (id) on delete cascade,
  add column if not exists status text not null default 'pending',
  add column if not exists review_message text,
  add column if not exists reviewed_by uuid references public.profiles (id),
  add column if not exists reviewed_at timestamptz;
alter table public.buy_requests drop constraint if exists buy_requests_unit_check;
alter table public.buy_requests add constraint buy_requests_unit_check check (unit in ('kg', 'tons', 'bags'));
alter table public.buy_requests drop constraint if exists buy_requests_shape_check;
alter table public.buy_requests drop constraint if exists buy_requests_shape_length_check;
update public.buy_requests set shape = case shape when 'Cut' then 'Processed' when 'Uncut' then 'Unprocessed' else shape end;
alter table public.buy_requests add constraint buy_requests_shape_length_check check (char_length(shape) <= 200);
alter table public.buy_requests drop constraint if exists buy_requests_status_check;
alter table public.buy_requests add constraint buy_requests_status_check check (status in ('pending', 'approved', 'rejected'));

alter table public.marketplace_settings enable row level security;
revoke all on public.marketplace_settings from anon, authenticated;
grant all privileges on public.marketplace_settings to service_role;

create or replace function public.enforce_marketplace_currency_setting()
returns trigger
language plpgsql
security definer
set search_path = ''
as $enforce_currency$
declare
  usd_is_enabled boolean;
begin
  if new.currency = 'USD' then
    select settings.usd_enabled
      into usd_is_enabled
      from public.marketplace_settings as settings
      where settings.id = true;
    if not coalesce(usd_is_enabled, false) then
      raise exception 'USD currency is currently disabled by the marketplace administrator'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$enforce_currency$;
revoke all on function public.enforce_marketplace_currency_setting() from public, anon, authenticated;

drop trigger if exists enforce_listing_currency_setting on public.listings;
create trigger enforce_listing_currency_setting
before insert or update of currency on public.listings
for each row execute function public.enforce_marketplace_currency_setting();

drop trigger if exists enforce_buy_request_currency_setting on public.buy_requests;
create trigger enforce_buy_request_currency_setting
before insert or update of currency on public.buy_requests
for each row execute function public.enforce_marketplace_currency_setting();

create or replace function public.apply_listing_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $apply_listing_fee$
declare
  fee_rate numeric;
begin
  if tg_op = 'INSERT' then
    select settings.listing_fee_rate
      into fee_rate
      from public.marketplace_settings as settings
      where settings.id = true;
    if fee_rate is null then
      raise exception 'Produce listing fee settings are unavailable'
        using errcode = '23514';
    end if;
  else
    fee_rate := old.platform_fee_rate;
  end if;

  new.platform_fee_rate := fee_rate;
  new.platform_fee_amount := round(new.seller_price * fee_rate, case when new.currency = 'TZS' then 0 else 2 end);
  new.price := new.seller_price + new.platform_fee_amount;
  return new;
end;
$apply_listing_fee$;
revoke all on function public.apply_listing_fee() from public, anon, authenticated;

drop trigger if exists apply_listing_fee on public.listings;
create trigger apply_listing_fee
before insert or update of seller_price, platform_fee_rate, platform_fee_amount, price, currency on public.listings
for each row execute function public.apply_listing_fee();

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $is_admin$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$is_admin$;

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

revoke all on function private.is_admin() from public, anon;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_website_account_active(uuid) to anon, authenticated;
grant execute on function private.is_admin() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $new_user$
begin
  insert into public.profiles (id, display_name, username, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'username', 'MM-' || lpad((1000 + floor(random() * 9000))::integer::text, 4, '0')),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    'user'
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$new_user$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.review_listing(p_id bigint, p_approved boolean, p_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $review_listing$
begin
  if not private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not p_approved and nullif(trim(p_message), '') is null then
    raise exception 'A rejection message is required';
  end if;
  update public.listings
  set status = case when p_approved then 'approved' else 'rejected' end,
      review_message = case when p_approved then null else trim(p_message) end,
      reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_id and status = 'pending';
  if not found then raise exception 'Pending seller listing not found'; end if;
end;
$review_listing$;

create or replace function public.review_buy_request(p_id bigint, p_approved boolean, p_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $review_buy_request$
begin
  if not private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not p_approved and nullif(trim(p_message), '') is null then
    raise exception 'A rejection message is required';
  end if;
  update public.buy_requests
  set status = case when p_approved then 'approved' else 'rejected' end,
      review_message = case when p_approved then null else trim(p_message) end,
      reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_id and status = 'pending';
  if not found then raise exception 'Pending buyer request not found'; end if;
end;
$review_buy_request$;

revoke all on function public.review_listing(bigint, boolean, text) from public, anon;
revoke all on function public.review_buy_request(bigint, boolean, text) from public, anon;
grant execute on function public.review_listing(bigint, boolean, text) to authenticated;
grant execute on function public.review_buy_request(bigint, boolean, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.website_accounts enable row level security;
alter table public.website_account_drafts enable row level security;
alter table public.listings enable row level security;
alter table public.buy_requests enable row level security;
revoke all on public.website_accounts from anon, authenticated;
grant all on public.website_accounts to service_role;
revoke all on public.website_account_drafts from anon, authenticated;
grant all on public.website_account_drafts to service_role;
create index if not exists listings_website_user_id_idx on public.listings (website_user_id);
create index if not exists listings_user_id_idx on public.listings (user_id);
create index if not exists listings_reviewed_by_idx on public.listings (reviewed_by);
create index if not exists buy_requests_website_user_id_idx on public.buy_requests (website_user_id);
create index if not exists buy_requests_user_id_idx on public.buy_requests (user_id);
create index if not exists buy_requests_reviewed_by_idx on public.buy_requests (reviewed_by);
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
revoke all on public.listings from anon, authenticated;
grant select, insert, update, delete on public.listings to authenticated;
revoke all on public.buy_requests from anon, authenticated;
grant select, insert, update, delete on public.buy_requests to authenticated;
grant all privileges on public.listings, public.buy_requests to service_role;

drop policy if exists "Users can view profiles" on public.profiles;
drop policy if exists "Users can insert profile" on public.profiles;
drop policy if exists "Users can update profile" on public.profiles;
drop policy if exists "Users and admins can view profiles" on public.profiles;
create policy "Users and admins can view profiles" on public.profiles for select to authenticated
using ((select auth.uid()) = id or (select private.is_admin()));

drop policy if exists "Users can manage their listings" on public.listings;
drop policy if exists "Anyone can read active listings" on public.listings;
drop policy if exists "Public can read approved listings" on public.listings;
drop policy if exists "Owners can read their listings" on public.listings;
drop policy if exists "Admins can read all listings" on public.listings;
drop policy if exists "Authenticated users can read listings" on public.listings;
drop policy if exists "Owners can submit listings" on public.listings;
drop policy if exists "Owners can edit returned listings" on public.listings;
drop policy if exists "Owners can delete returned listings" on public.listings;
create policy "Public can read approved listings" on public.listings for select to anon
using (status = 'approved' and is_active = true and (select private.is_website_account_active(website_user_id)));
create policy "Authenticated users can read listings" on public.listings for select to authenticated
using (
  (select auth.uid()) = user_id
  or (select private.is_admin())
  or (status = 'approved' and is_active = true and (select private.is_website_account_active(website_user_id)))
);
create policy "Owners can submit listings" on public.listings for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'pending' and review_message is null and reviewed_by is null and reviewed_at is null);
create policy "Owners can edit returned listings" on public.listings for update to authenticated
using ((select auth.uid()) = user_id and status in ('pending', 'rejected'))
with check ((select auth.uid()) = user_id and status = 'pending' and review_message is null and reviewed_by is null and reviewed_at is null);
create policy "Owners can delete returned listings" on public.listings for delete to authenticated
using ((select auth.uid()) = user_id and status in ('pending', 'rejected'));

drop policy if exists "Users can manage their buy requests" on public.buy_requests;
drop policy if exists "Anyone can read active buy requests" on public.buy_requests;
drop policy if exists "Public can read approved buy requests" on public.buy_requests;
drop policy if exists "Owners can read their buy requests" on public.buy_requests;
drop policy if exists "Admins can read all buy requests" on public.buy_requests;
drop policy if exists "Authenticated users can read buy requests" on public.buy_requests;
drop policy if exists "Owners can submit buy requests" on public.buy_requests;
drop policy if exists "Owners can edit returned buy requests" on public.buy_requests;
drop policy if exists "Owners can delete returned buy requests" on public.buy_requests;
create policy "Public can read approved buy requests" on public.buy_requests for select to anon
using (status = 'approved' and is_active = true and (select private.is_website_account_active(website_user_id)));
create policy "Authenticated users can read buy requests" on public.buy_requests for select to authenticated
using (
  (select auth.uid()) = user_id
  or (select private.is_admin())
  or (status = 'approved' and is_active = true and (select private.is_website_account_active(website_user_id)))
);
create policy "Owners can submit buy requests" on public.buy_requests for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'pending' and review_message is null and reviewed_by is null and reviewed_at is null);
create policy "Owners can edit returned buy requests" on public.buy_requests for update to authenticated
using ((select auth.uid()) = user_id and status in ('pending', 'rejected'))
with check ((select auth.uid()) = user_id and status = 'pending' and review_message is null and reviewed_by is null and reviewed_at is null);
create policy "Owners can delete returned buy requests" on public.buy_requests for delete to authenticated
using ((select auth.uid()) = user_id and status in ('pending', 'rejected'));

alter table public.subscription_plans enable row level security;
alter table public.account_subscriptions enable row level security;
revoke all on public.subscription_plans, public.account_subscriptions from anon, authenticated;
drop policy if exists "Public can read active subscription plans" on public.subscription_plans;
create policy "Public can read active subscription plans" on public.subscription_plans for select to anon, authenticated
using (is_active = true);
grant select on public.subscription_plans to anon, authenticated;
grant all privileges on public.subscription_plans, public.account_subscriptions to service_role;

create or replace view public.marketplace_listings
with (security_barrier = true)
as
select listing.id, listing.produce_name, listing.weight, listing.unit, listing.price, listing.currency,
  listing.country, listing.region, listing.district, listing.image_path, listing.status, listing.created_at, listing.is_active,
  listing.listing_type, listing.smallest_package_weight, listing.largest_package_weight, listing.package_weight_unit,
  listing.seller_price, listing.platform_fee_rate, listing.platform_fee_amount, listing.other_details
from public.listings as listing
where listing.status = 'approved' and listing.is_active = true
  and (
    listing.website_user_id is null
    or private.is_website_account_active(listing.website_user_id)
  );

create or replace view public.marketplace_buy_requests
with (security_barrier = true)
as
select request.id, request.produce_name, request.weight, request.unit, request.color,
  request.shape, request.quality, request.offer, request.currency, request.location,
  request.status, request.created_at, request.is_active
from public.buy_requests as request
where request.status = 'approved' and request.is_active = true
  and (
    request.website_user_id is null
    or private.is_website_account_active(request.website_user_id)
  );

grant select on public.marketplace_listings, public.marketplace_buy_requests to anon, authenticated;

drop view if exists public.market_listing_feed;

create view public.market_listing_feed
with (security_barrier = true)
as
select listing.*,
  exists (
    select 1 from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller
from public.listings as listing
where listing.status = 'approved' and listing.is_active = true
  and (
    listing.website_user_id is null
    or private.is_website_account_active(listing.website_user_id)
  );
grant select on public.market_listing_feed to anon, authenticated;

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('produce-images', 'produce-images', false, array['image/png', 'image/jpeg'], 5242880)
on conflict (id) do update set public = false, allowed_mime_types = excluded.allowed_mime_types, file_size_limit = excluded.file_size_limit;

drop policy if exists "Owners upload produce images" on storage.objects;
drop policy if exists "Owners and reviewers read produce images" on storage.objects;
drop policy if exists "Public can read approved produce images" on storage.objects;
create policy "Owners upload produce images" on storage.objects for insert to authenticated
with check (bucket_id = 'produce-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners and reviewers read produce images" on storage.objects for select to authenticated
using (
  bucket_id = 'produce-images'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_admin())
    or exists (select 1 from public.marketplace_listings where image_path = name)
  )
);
create policy "Public can read approved produce images" on storage.objects for select to anon, authenticated
using (
  bucket_id = 'produce-images'
  and exists (select 1 from public.marketplace_listings where image_path = name)
);