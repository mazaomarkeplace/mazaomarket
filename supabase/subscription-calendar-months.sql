begin;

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

do $verify_tanzania_calendar_month$
declare
  computed_expiry timestamptz;
begin
  computed_expiry := (
    (
      '2026-12-12 07:00:00+00'::timestamptz
      at time zone 'Africa/Dar_es_Salaam'
    )
    + make_interval(months => 1)
    - interval '1 day'
  ) at time zone 'Africa/Dar_es_Salaam';

  if computed_expiry is distinct from '2027-01-11 07:00:00+00'::timestamptz then
    raise exception 'Tanzania calendar-month subscription expiry validation failed';
  end if;
end;
$verify_tanzania_calendar_month$;

do $update_subscription_guide$
begin
  if to_regclass('public.user_guide_content') is not null then
    execute $update_guide$
      update public.user_guide_content
      set english_content = replace(
            english_content,
            'Each subscription month is 30 days;',
            'Subscription duration follows calendar months in Tanzania time, not fixed 30-day periods. For example, a one-month plan confirmed at 10:00 on 12 December 2026 expires at 10:00 on 11 January 2027;'
          ),
          swahili_content = replace(
            swahili_content,
            'Kila mwezi wa usajili ni siku 30;',
            'Muda wa usajili huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, si kwa siku 30 zisizobadilika. Kwa mfano, mpango wa mwezi mmoja ukithibitishwa saa 10:00 tarehe 12 Desemba 2026 utaisha saa 10:00 tarehe 11 Januari 2027;'
          ),
          updated_at = now()
      where id = 1
        and (
          english_content like '%Each subscription month is 30 days;%'
          or swahili_content like '%Kila mwezi wa usajili ni siku 30;%'
        );
    $update_guide$;
  end if;
end;
$update_subscription_guide$;

notify pgrst, 'reload schema';
commit;
