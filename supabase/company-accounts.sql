alter table public.website_accounts
  add column if not exists account_type text not null default 'individual_trader',
  add column if not exists company_name text,
  add column if not exists company_registration_number text,
  add column if not exists company_representative_name text,
  add column if not exists delivery_country text,
  add column if not exists delivery_region text,
  add column if not exists delivery_district text,
  add column if not exists delivery_address text;

alter table public.website_accounts
  alter column account_type set default 'individual_trader',
  drop constraint if exists website_accounts_account_type_check;

update public.website_accounts
set account_type = 'individual_trader'
where account_type = 'individual';

alter table public.website_accounts
  add constraint website_accounts_account_type_check
  check (account_type in ('individual_trader', 'farmer_producer', 'company'));

create unique index if not exists website_accounts_company_registration_number_unique
  on public.website_accounts (lower(btrim(company_registration_number)))
  where account_type = 'company';
