alter table public.marketplace_settings
  add column if not exists auto_publish_submissions boolean not null default false;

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

create or replace function private.auto_publish_after_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $auto_publish_after_submission$
begin
  if new.status = 'pending' then
    perform private.auto_publish_eligible_submissions(new.website_user_id, new.user_id, false);
  end if;
  return new;
end;
$auto_publish_after_submission$;

create or replace function private.auto_publish_after_eligibility_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $auto_publish_after_eligibility_change$
begin
  perform private.auto_publish_eligible_submissions(new.website_user_id, null, false);
  return new;
end;
$auto_publish_after_eligibility_change$;

create or replace function private.auto_publish_after_setting_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $auto_publish_after_setting_change$
begin
  if new.auto_publish_submissions and not old.auto_publish_submissions then
    perform private.auto_publish_eligible_submissions(null, null, true);
  end if;
  return new;
end;
$auto_publish_after_setting_change$;

create or replace function private.auto_publish_after_account_reactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $auto_publish_after_account_reactivation$
begin
  perform private.auto_publish_eligible_submissions(new.id, null, false);
  return new;
end;
$auto_publish_after_account_reactivation$;

drop trigger if exists enforce_listing_auto_publish_eligibility on public.listings;
drop trigger if exists enforce_buy_request_auto_publish_eligibility on public.buy_requests;
drop trigger if exists auto_publish_pending_listing on public.listings;
drop trigger if exists auto_publish_pending_buy_request on public.buy_requests;
drop trigger if exists auto_publish_after_licence_approval on public.website_account_certificates;
drop trigger if exists auto_publish_after_subscription_activation on public.account_subscriptions;
drop trigger if exists auto_publish_after_account_reactivation on public.website_accounts;
drop trigger if exists auto_publish_after_setting_enabled on public.marketplace_settings;

create trigger enforce_listing_auto_publish_eligibility
before insert or update of status on public.listings
for each row execute function private.enforce_auto_publish_eligibility();

create trigger enforce_buy_request_auto_publish_eligibility
before insert or update of status on public.buy_requests
for each row execute function private.enforce_auto_publish_eligibility();

create trigger auto_publish_pending_listing
after insert or update of status on public.listings
for each row
when (new.status = 'pending')
execute function private.auto_publish_after_submission();

create trigger auto_publish_pending_buy_request
after insert or update of status on public.buy_requests
for each row
when (new.status = 'pending')
execute function private.auto_publish_after_submission();

create trigger auto_publish_after_licence_approval
after insert or update of status on public.website_account_certificates
for each row
when (new.status = 'approved')
execute function private.auto_publish_after_eligibility_change();

create trigger auto_publish_after_subscription_activation
after insert or update of status, starts_at, expires_at on public.account_subscriptions
for each row
when (new.status = 'active')
execute function private.auto_publish_after_eligibility_change();

create trigger auto_publish_after_account_reactivation
after update of is_active on public.website_accounts
for each row
when (new.is_active = true)
execute function private.auto_publish_after_account_reactivation();

create trigger auto_publish_after_setting_enabled
after update of auto_publish_submissions on public.marketplace_settings
for each row
when (new.auto_publish_submissions = true and old.auto_publish_submissions = false)
execute function private.auto_publish_after_setting_change();

revoke all on function private.auto_publish_eligible_submissions(uuid, uuid, boolean)
  from public, anon, authenticated;
revoke all on function private.enforce_auto_publish_eligibility()
  from public, anon, authenticated;
revoke all on function private.auto_publish_after_submission()
  from public, anon, authenticated;
revoke all on function private.auto_publish_after_eligibility_change()
  from public, anon, authenticated;
revoke all on function private.auto_publish_after_setting_change()
  from public, anon, authenticated;
revoke all on function private.auto_publish_after_account_reactivation()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
