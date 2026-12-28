begin;

alter table public.website_accounts
  add column if not exists email_edit_unlocked boolean not null default false,
  add column if not exists phone_edit_unlocked boolean not null default false;

do $$
begin
  if exists (
    select 1
    from public.website_accounts
    group by lower(btrim(email))
    having count(*) > 1
  ) then
    raise exception 'Resolve duplicate website account email addresses before applying this migration.';
  end if;
end;
$$;

create unique index if not exists website_accounts_email_case_insensitive_unique
  on public.website_accounts (lower(btrim(email)));

create table if not exists public.website_account_email_change_requests (
  account_id uuid primary key references public.website_accounts (id) on delete cascade,
  new_email text not null check (char_length(btrim(new_email)) between 3 and 254),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  requested_at timestamptz not null default now()
);

alter table public.website_account_email_change_requests enable row level security;
revoke all on public.website_account_email_change_requests from public, anon, authenticated;
grant all on public.website_account_email_change_requests to service_role;

create or replace function public.issue_website_account_email_change(
  p_account_id uuid,
  p_new_email text,
  p_token_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_account public.website_accounts%rowtype;
  previous_request timestamptz;
begin
  if p_new_email is null
    or p_new_email <> lower(btrim(p_new_email))
    or char_length(p_new_email) not between 3 and 254
    or p_new_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_token_hash is null
    or p_token_hash !~ '^[a-f0-9]{64}$'
    or p_expires_at is null
    or p_expires_at <= now()
    or p_expires_at > now() + interval '1 hour'
  then
    raise exception using errcode = '22023', message = 'INVALID_EMAIL_CHANGE_REQUEST';
  end if;

  select * into current_account
  from public.website_accounts
  where id = p_account_id and is_active
  for update;

  if not found or not current_account.email_edit_unlocked then
    return false;
  end if;
  if lower(btrim(current_account.email)) = p_new_email then
    raise exception using errcode = 'P0001', message = 'EMAIL_ALREADY_CURRENT';
  end if;
  if exists (
    select 1
    from public.website_accounts
    where id <> p_account_id and lower(btrim(email)) = p_new_email
  ) then
    raise exception using errcode = 'P0001', message = 'EMAIL_ALREADY_IN_USE';
  end if;

  select requested_at into previous_request
  from public.website_account_email_change_requests
  where account_id = p_account_id;
  if previous_request is not null and previous_request > now() - interval '1 minute' then
    raise exception using errcode = 'P0001', message = 'EMAIL_CHANGE_RATE_LIMITED';
  end if;

  insert into public.website_account_email_change_requests (account_id, new_email, token_hash, expires_at, requested_at)
  values (p_account_id, p_new_email, p_token_hash, p_expires_at, now())
  on conflict (account_id) do update
  set new_email = excluded.new_email,
      token_hash = excluded.token_hash,
      expires_at = excluded.expires_at,
      requested_at = excluded.requested_at;

  return true;
end;
$$;

create or replace function public.complete_website_account_email_change(p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  change_request public.website_account_email_change_requests%rowtype;
  current_account public.website_accounts%rowtype;
  change_account_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;

  select account_id into change_account_id
  from public.website_account_email_change_requests
  where token_hash = p_token_hash and expires_at > now();
  if change_account_id is null then
    return false;
  end if;

  select * into current_account
  from public.website_accounts
  where id = change_account_id and is_active
  for update;
  if not found or not current_account.email_edit_unlocked then
    return false;
  end if;

  select * into change_request
  from public.website_account_email_change_requests
  where account_id = change_account_id
    and token_hash = p_token_hash
    and expires_at > now()
  for update;
  if not found then
    return false;
  end if;

  if lower(btrim(current_account.email)) = change_request.new_email then
    raise exception using errcode = 'P0001', message = 'EMAIL_ALREADY_CURRENT';
  end if;
  if exists (
    select 1
    from public.website_accounts
    where id <> change_request.account_id
      and lower(btrim(email)) = change_request.new_email
  ) then
    raise exception using errcode = 'P0001', message = 'EMAIL_ALREADY_IN_USE';
  end if;

  delete from public.website_account_email_change_requests
  where account_id = change_request.account_id and token_hash = p_token_hash;
  if not found then
    return false;
  end if;

  update public.website_accounts
  set email = change_request.new_email,
      email_edit_unlocked = false
  where id = change_request.account_id
  returning * into current_account;

  delete from public.website_password_resets
  where account_id = change_request.account_id;

  return true;
end;
$$;

create or replace function public.save_website_account_phone_change(
  p_account_id uuid,
  p_phone text
)
returns table (phone text, phone_edit_unlocked boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_account public.website_accounts%rowtype;
begin
  if p_phone is null or char_length(btrim(p_phone)) not between 1 and 40 then
    raise exception using errcode = '22023', message = 'INVALID_PHONE_NUMBER';
  end if;

  select * into current_account
  from public.website_accounts
  where id = p_account_id and is_active
  for update;
  if not found or not current_account.phone_edit_unlocked then
    return;
  end if;
  if coalesce(btrim(current_account.phone), '') = btrim(p_phone) then
    raise exception using errcode = 'P0001', message = 'PHONE_ALREADY_CURRENT';
  end if;

  update public.website_accounts
  set phone = btrim(p_phone),
      phone_edit_unlocked = false
  where id = p_account_id
  returning * into current_account;

  return query select current_account.phone, current_account.phone_edit_unlocked;
end;
$$;

revoke all on function public.issue_website_account_email_change(uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.complete_website_account_email_change(text) from public, anon, authenticated;
revoke all on function public.save_website_account_phone_change(uuid, text) from public, anon, authenticated;
grant execute on function public.issue_website_account_email_change(uuid, text, text, timestamptz) to service_role;
grant execute on function public.complete_website_account_email_change(text) to service_role;
grant execute on function public.save_website_account_phone_change(uuid, text) to service_role;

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
  'website_account_email_change',
  'Thibitisha anwani yako mpya ya barua pepe ya Mazaomarket',
  E'Hujambo {{displayName}},\n\nIli kuthibitisha mabadiliko ya anwani ya barua pepe kwenye akaunti yako ya Mazaomarket, fungua kiungo hiki cha matumizi ya mara moja. Muda wake ni dakika 30:\n\n{{confirmationUrl}}\n\nAnwani ya barua pepe ya akaunti yako haitabadilika hadi uthibitishe. Ikiwa hukuomba mabadiliko haya, puuza ujumbe huu.'
)
on conflict (template_key) do update
set swahili_subject = excluded.swahili_subject,
    swahili_body = excluded.swahili_body,
    updated_at = now();

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('A verification link was sent to your new email. Your account email will change after you confirm it.', 'Kiungo cha uthibitishaji kimetumwa kwa barua pepe yako mpya. Barua pepe ya akaunti yako itabadilika baada ya kuthibitisha.'),
  ('Allow one email address change for {{value1}}? The new address must be verified.', 'Unaruhusu {{value1}} kubadilisha anwani ya barua pepe mara moja? Anwani mpya lazima ithibitishwe.'),
  ('Allow one phone number change for {{value1}}? The permission locks after the user saves.', 'Unaruhusu {{value1}} kubadilisha nambari ya simu mara moja? Ruhusa itafungwa baada ya mtumiaji kuhifadhi.'),
  ('Allow one email address update for {{value1}}', 'Ruhusu sasisho moja la anwani ya barua pepe kwa {{value1}}'),
  ('Allow one phone number update for {{value1}}', 'Ruhusu sasisho moja la nambari ya simu kwa {{value1}}'),
  ('An account with this email already exists.', 'Akaunti yenye barua pepe hii tayari ipo.'),
  ('Choose a valid account detail to update.', 'Chagua taarifa halali ya akaunti ya kusasisha.'),
  ('Could not request an email address change. Please try again.', 'Imeshindikana kuomba mabadiliko ya anwani ya barua pepe. Tafadhali jaribu tena.'),
  ('Could not update your phone number. Please try again.', 'Imeshindikana kusasisha nambari yako ya simu. Tafadhali jaribu tena.'),
  ('Disabled; an admin must enable it.', 'Imezimwa; msimamizi anapaswa kuiwasha.'),
  ('Disabled; the six-month lock applies.', 'Imezimwa; kizuizi cha miezi sita kinatumika.'),
  ('Email address editing is no longer enabled for this account.', 'Uhariri wa anwani ya barua pepe haujawashwa tena kwa akaunti hii.'),
  ('Email address editing is not enabled for this account.', 'Uhariri wa anwani ya barua pepe haujawashwa kwa akaunti hii.'),
  ('Email editing disabled for {{value1}}.', 'Uhariri wa barua pepe umezimwa kwa {{value1}}.'),
  ('Enabled; automatically locks after the user saves.', 'Imewashwa; itafungwa tena baada ya mtumiaji kuhifadhi.'),
  ('Enabled; locks after the new email is verified.', 'Imewashwa; itafungwa tena baada ya barua pepe mpya kuthibitishwa.'),
  ('Enter a phone number of 40 characters or fewer.', 'Weka nambari ya simu yenye herufi 40 au chini.'),
  ('Enter a valid email address.', 'Weka anwani halali ya barua pepe.'),
  ('Enter a valid phone number of 40 characters or fewer.', 'Weka nambari halali ya simu yenye herufi 40 au chini.'),
  ('Enter the account detail you want to update.', 'Weka taarifa ya akaunti unayotaka kusasisha.'),
  ('New email address', 'Anwani mpya ya barua pepe'),
  ('New phone number', 'Nambari mpya ya simu'),
  ('One-time email edit', 'Uhariri wa barua pepe mara moja'),
  ('One-time email edit enabled for {{value1}}.', 'Uhariri wa barua pepe wa mara moja umewashwa kwa {{value1}}.'),
  ('One-time phone edit', 'Uhariri wa nambari ya simu mara moja'),
  ('One-time phone edit enabled for {{value1}}.', 'Uhariri wa nambari ya simu wa mara moja umewashwa kwa {{value1}}.'),
  ('One-time payout edit', 'Uhariri wa taarifa za malipo mara moja'),
  ('Phone editing disabled for {{value1}}.', 'Uhariri wa nambari ya simu umezimwa kwa {{value1}}.'),
  ('Phone number editing is not enabled for this account.', 'Uhariri wa nambari ya simu haujawashwa kwa akaunti hii.'),
  ('Save phone number', 'Hifadhi nambari ya simu'),
  ('Send verification link', 'Tuma kiungo cha uthibitishaji'),
  ('Sending…', 'Inatuma…'),
  ('Sign in to update your account details.', 'Ingia ili kusasisha taarifa za akaunti yako.'),
  ('That is already your current email address.', 'Hiyo ndiyo anwani yako ya sasa ya barua pepe.'),
  ('That is already your current phone number.', 'Hiyo ndiyo nambari yako ya sasa ya simu.'),
  ('The verification email could not be sent. Please try again later.', 'Barua pepe ya uthibitishaji haikuweza kutumwa. Tafadhali jaribu tena baadaye.'),
  ('Wait one minute before requesting another verification link.', 'Subiri dakika moja kabla ya kuomba kiungo kingine cha uthibitishaji.'),
  ('Your phone number was updated.', 'Nambari yako ya simu imesasishwa.')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

notify pgrst, 'reload schema';
commit;
