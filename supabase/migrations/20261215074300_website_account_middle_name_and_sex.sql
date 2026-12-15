begin;

alter table public.website_accounts
  add column if not exists middle_name text,
  add column if not exists sex text;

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

commit;
