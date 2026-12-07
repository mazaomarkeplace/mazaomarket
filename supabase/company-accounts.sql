alter table public.website_accounts
  add column if not exists account_type text not null default 'individual',
  add column if not exists company_name text,
  add column if not exists company_registration_number text,
  add column if not exists company_representative_name text,
  add column if not exists delivery_country text,
  add column if not exists delivery_region text,
  add column if not exists delivery_district text,
  add column if not exists delivery_address text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.website_accounts'::regclass
      and conname = 'website_accounts_account_type_check'
  ) then
    alter table public.website_accounts
      add constraint website_accounts_account_type_check
      check (account_type in ('individual', 'company'));
  end if;
end;
$$;

create unique index if not exists website_accounts_company_registration_number_unique
  on public.website_accounts (lower(btrim(company_registration_number)))
  where account_type = 'company';
