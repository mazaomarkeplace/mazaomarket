alter table public.website_accounts
  add column if not exists preferred_language text;

alter table public.profiles
  add column if not exists preferred_language text;

alter table public.website_accounts
  drop constraint if exists website_accounts_preferred_language_check,
  add constraint website_accounts_preferred_language_check
    check (preferred_language is null or preferred_language in ('en', 'sw'));

alter table public.profiles
  drop constraint if exists profiles_preferred_language_check,
  add constraint profiles_preferred_language_check
    check (preferred_language is null or preferred_language in ('en', 'sw'));

create table if not exists public.email_template_translations (
  template_key text primary key,
  swahili_subject text not null check (char_length(btrim(swahili_subject)) between 1 and 2000),
  swahili_body text not null check (char_length(btrim(swahili_body)) between 1 and 30000),
  updated_at timestamptz not null default now()
);

alter table public.email_template_translations enable row level security;
revoke all on public.email_template_translations from anon, authenticated;
grant all on public.email_template_translations to service_role;

alter table public.staff_task_completions
  drop constraint if exists staff_task_completions_task_type_check,
  add constraint staff_task_completions_task_type_check check (task_type in (
    'listing_review', 'buyer_request_review', 'certificate_review',
    'marketplace_order', 'marketplace_delivery', 'marketplace_payout',
    'marketplace_dispute', 'buyer_refund', 'support_thread',
    'website_account', 'translation_pair', 'email_template', 'homepage_setting',
    'account_setting', 'subscription_payment'
  ));

create or replace function public.claim_staff_task(
  p_staff_member_id bigint,
  p_task_type text,
  p_task_id text
)
returns table (staff_member_id bigint, claimed_at timestamptz, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $claim_staff_task$
begin
  if p_task_type not in (
    'listing_review', 'buyer_request_review', 'certificate_review',
    'marketplace_order', 'marketplace_order_item', 'marketplace_delivery',
    'marketplace_payout', 'marketplace_dispute', 'buyer_refund',
    'subscription_payment', 'support_thread',
    'website_account', 'translation_pair', 'email_template',
    'homepage_headline', 'homepage_setting'
  ) or nullif(trim(p_task_id), '') is null or length(p_task_id) > 160 then
    raise exception 'Choose a valid staff task.' using errcode = '22023';
  end if;

  insert into public.staff_task_claims as claims (
    task_type, task_id, staff_member_id, claimed_at, expires_at
  ) values (
    p_task_type, trim(p_task_id), p_staff_member_id, now(), now() + interval '15 minutes'
  )
  on conflict (task_type, task_id) do update
  set staff_member_id = excluded.staff_member_id,
      claimed_at = case
        when claims.staff_member_id = excluded.staff_member_id then claims.claimed_at
        else now()
      end,
      expires_at = now() + interval '15 minutes'
  where claims.expires_at <= now()
     or claims.staff_member_id = excluded.staff_member_id;

  return query
  select claims.staff_member_id, claims.claimed_at, claims.expires_at
  from public.staff_task_claims as claims
  where claims.task_type = p_task_type
    and claims.task_id = trim(p_task_id)
    and claims.staff_member_id = p_staff_member_id;
end;
$claim_staff_task$;

notify pgrst, 'reload schema';
