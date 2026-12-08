alter table public.website_accounts
  add column if not exists bank_name text,
  add column if not exists bank_account_number text,
  add column if not exists bank_account_holder_name text,
  add column if not exists bank_info_added_at timestamptz,
  add column if not exists bank_info_updated_at timestamptz,
  add column if not exists bank_info_edit_unlocked boolean not null default false;

create table if not exists public.website_account_payout_methods (
  id uuid primary key default gen_random_uuid(),
  website_user_id uuid not null references public.website_accounts(id) on delete cascade,
  method_type text not null check (method_type in ('bank', 'mobile_money', 'lipa_number')),
  provider text not null check (char_length(btrim(provider)) between 1 and 120),
  account_name text not null check (char_length(btrim(account_name)) between 1 and 120),
  account_number text not null check (char_length(btrim(account_number)) between 4 and 64),
  reference_number text check (reference_number is null or char_length(reference_number) <= 120),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists website_account_payout_methods_one_primary
  on public.website_account_payout_methods (website_user_id)
  where is_primary;

create index if not exists website_account_payout_methods_user_id
  on public.website_account_payout_methods (website_user_id);

alter table public.website_account_payout_methods enable row level security;
revoke all on public.website_account_payout_methods from public, anon, authenticated;
grant all on public.website_account_payout_methods to service_role;

alter table public.website_accounts
  drop constraint if exists website_accounts_bank_information_check;

alter table public.website_accounts
  add constraint website_accounts_bank_information_check check (
    (
      bank_name is null
      and bank_account_number is null
      and bank_account_holder_name is null
    )
    or (
      bank_name is not null and char_length(bank_name) between 1 and 120
      and bank_account_number is not null and char_length(bank_account_number) between 4 and 64
      and bank_account_holder_name is not null and char_length(bank_account_holder_name) between 1 and 120
      and bank_info_added_at is not null
      and bank_info_updated_at is not null
    )
  );

alter table public.marketplace_order_items
  add column if not exists payout_bank_name text,
  add column if not exists payout_bank_account_number text,
  add column if not exists payout_bank_account_holder_name text,
  add column if not exists payout_bank_snapshot_at timestamptz,
  add column if not exists payout_method_type text,
  add column if not exists payout_provider text,
  add column if not exists payout_account_name text,
  add column if not exists payout_account_number text,
  add column if not exists payout_reference_number text,
  add column if not exists payout_method_snapshot_at timestamptz;

alter table public.marketplace_order_items
  drop constraint if exists marketplace_order_items_payout_method_snapshot_check;

alter table public.marketplace_order_items
  add constraint marketplace_order_items_payout_method_snapshot_check check (
    (
      payout_method_type is null
      and payout_provider is null
      and payout_account_name is null
      and payout_account_number is null
      and payout_reference_number is null
      and payout_method_snapshot_at is null
    )
    or (
      payout_method_type is not null
      and payout_method_type in ('bank', 'mobile_money', 'lipa_number')
      and payout_provider is not null
      and payout_account_name is not null
      and payout_account_number is not null
      and payout_method_snapshot_at is not null
    )
  );

insert into public.website_account_payout_methods (
  website_user_id, method_type, provider, account_name, account_number, is_primary, created_at, updated_at
)
select
  account.id, 'bank', account.bank_name, account.bank_account_holder_name,
  account.bank_account_number, true,
  coalesce(account.bank_info_added_at, now()), coalesce(account.bank_info_updated_at, now())
from public.website_accounts as account
where account.bank_name is not null
  and account.bank_account_number is not null
  and account.bank_account_holder_name is not null
  and not exists (
    select 1
    from public.website_account_payout_methods as method
    where method.website_user_id = account.id
  );

update public.marketplace_order_items as item
set payout_method_type = 'bank',
    payout_provider = item.payout_bank_name,
    payout_account_name = item.payout_bank_account_holder_name,
    payout_account_number = item.payout_bank_account_number,
    payout_method_snapshot_at = coalesce(item.payout_bank_snapshot_at, now())
where item.payout_method_type is null
  and item.payout_bank_name is not null
  and item.payout_bank_account_number is not null
  and item.payout_bank_account_holder_name is not null;

create or replace function public.save_website_account_payout_methods(
  p_account_id uuid,
  p_methods jsonb
)
returns table (
  bank_info_added_at timestamptz,
  bank_info_updated_at timestamptz,
  bank_info_edit_unlocked boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_account public.website_accounts%rowtype;
  method_value jsonb;
  method_count integer;
  primary_count integer;
  primary_method_type text;
  primary_provider text;
  primary_account_name text;
  primary_account_number text;
  primary_reference_number text;
  method_type_value text;
  provider_value text;
  account_name_value text;
  account_number_value text;
  reference_number_value text;
begin
  if jsonb_typeof(p_methods) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'PAYOUT_METHODS_REQUIRED';
  end if;

  method_count := jsonb_array_length(p_methods);
  if method_count < 1 or method_count > 10 then
    raise exception using errcode = '22023', message = 'INVALID_PAYOUT_METHOD_COUNT';
  end if;

  select count(*) filter (where value->>'is_primary' = 'true')
  into primary_count
  from jsonb_array_elements(p_methods) as methods(value);
  if primary_count <> 1 then
    raise exception using errcode = '22023', message = 'ONE_PRIMARY_PAYOUT_METHOD_REQUIRED';
  end if;

  for method_value in select value from jsonb_array_elements(p_methods) as methods(value)
  loop
    if jsonb_typeof(method_value->'method_type') is distinct from 'string'
      or jsonb_typeof(method_value->'provider') is distinct from 'string'
      or jsonb_typeof(method_value->'account_name') is distinct from 'string'
      or jsonb_typeof(method_value->'account_number') is distinct from 'string'
      or jsonb_typeof(method_value->'is_primary') is distinct from 'boolean'
    then
      raise exception using errcode = '22023', message = 'INVALID_PAYOUT_METHOD';
    end if;

    method_type_value := btrim(method_value->>'method_type');
    provider_value := btrim(method_value->>'provider');
    account_name_value := btrim(method_value->>'account_name');
    account_number_value := btrim(method_value->>'account_number');
    reference_number_value := nullif(btrim(method_value->>'reference_number'), '');

    if method_type_value not in ('bank', 'mobile_money', 'lipa_number')
      or char_length(provider_value) not between 1 and 120
      or char_length(account_name_value) not between 1 and 120
      or char_length(account_number_value) not between 4 and 64
      or (reference_number_value is not null and char_length(reference_number_value) > 120)
    then
      raise exception using errcode = '22023', message = 'INVALID_PAYOUT_METHOD';
    end if;
  end loop;

  select * into current_account
  from public.website_accounts
  where id = p_account_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'ACCOUNT_NOT_FOUND';
  end if;

  if current_account.bank_info_added_at is not null
    and not current_account.bank_info_edit_unlocked
    and current_account.bank_info_updated_at > now() - interval '6 months'
  then
    raise exception using errcode = 'P0001', message = 'PAYOUT_INFORMATION_LOCKED';
  end if;

  select
    btrim(value->>'method_type'),
    btrim(value->>'provider'),
    btrim(value->>'account_name'),
    btrim(value->>'account_number'),
    nullif(btrim(value->>'reference_number'), '')
  into
    primary_method_type,
    primary_provider,
    primary_account_name,
    primary_account_number,
    primary_reference_number
  from jsonb_array_elements(p_methods) as methods(value)
  where (value->>'is_primary')::boolean
  limit 1;

  delete from public.website_account_payout_methods
  where website_user_id = p_account_id;

  insert into public.website_account_payout_methods (
    website_user_id, method_type, provider, account_name, account_number, reference_number, is_primary
  )
  select
    p_account_id,
    btrim(value->>'method_type'),
    btrim(value->>'provider'),
    btrim(value->>'account_name'),
    btrim(value->>'account_number'),
    nullif(btrim(value->>'reference_number'), ''),
    (value->>'is_primary')::boolean
  from jsonb_array_elements(p_methods) as methods(value);

  update public.website_accounts as account
  set bank_name = case when primary_method_type = 'bank' then primary_provider else null end,
      bank_account_number = case when primary_method_type = 'bank' then primary_account_number else null end,
      bank_account_holder_name = case when primary_method_type = 'bank' then primary_account_name else null end,
      bank_info_added_at = coalesce(account.bank_info_added_at, now()),
      bank_info_updated_at = now(),
      bank_info_edit_unlocked = false
  where account.id = p_account_id
  returning * into current_account;

  update public.marketplace_order_items as item
  set payout_method_type = primary_method_type,
      payout_provider = primary_provider,
      payout_account_name = primary_account_name,
      payout_account_number = primary_account_number,
      payout_reference_number = primary_reference_number,
      payout_method_snapshot_at = now(),
      payout_bank_name = case when primary_method_type = 'bank' then primary_provider else null end,
      payout_bank_account_number = case when primary_method_type = 'bank' then primary_account_number else null end,
      payout_bank_account_holder_name = case when primary_method_type = 'bank' then primary_account_name else null end,
      payout_bank_snapshot_at = case when primary_method_type = 'bank' then now() else null end
  where item.seller_id = p_account_id
    and item.status = 'payout_due'
    and item.payout_method_type is null;

  return query select
    current_account.bank_info_added_at,
    current_account.bank_info_updated_at,
    current_account.bank_info_edit_unlocked;
end;
$$;

revoke all on function public.save_website_account_payout_methods(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_website_account_payout_methods(uuid, jsonb) to service_role;

create or replace function public.snapshot_marketplace_payout_bank_information()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  payout_method public.website_account_payout_methods%rowtype;
begin
  if new.status = 'payout_due'
    and (tg_op = 'INSERT' or old.status is distinct from new.status)
  then
    new.payout_method_type = null;
    new.payout_provider = null;
    new.payout_account_name = null;
    new.payout_account_number = null;
    new.payout_reference_number = null;
    new.payout_method_snapshot_at = null;
    new.payout_bank_name = null;
    new.payout_bank_account_number = null;
    new.payout_bank_account_holder_name = null;
    new.payout_bank_snapshot_at = null;

    if new.seller_id is not null then
      select * into payout_method
      from public.website_account_payout_methods as method
      where method.website_user_id = new.seller_id
        and method.is_primary
      limit 1;

      if found then
        new.payout_method_type = payout_method.method_type;
        new.payout_provider = payout_method.provider;
        new.payout_account_name = payout_method.account_name;
        new.payout_account_number = payout_method.account_number;
        new.payout_reference_number = payout_method.reference_number;
        new.payout_method_snapshot_at = now();
        if payout_method.method_type = 'bank' then
          new.payout_bank_name = payout_method.provider;
          new.payout_bank_account_number = payout_method.account_number;
          new.payout_bank_account_holder_name = payout_method.account_name;
          new.payout_bank_snapshot_at = now();
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists marketplace_order_items_payout_bank_snapshot on public.marketplace_order_items;
create trigger marketplace_order_items_payout_bank_snapshot
before insert or update of status on public.marketplace_order_items
for each row execute function public.snapshot_marketplace_payout_bank_information();

revoke all on function public.snapshot_marketplace_payout_bank_information() from public, anon, authenticated;

update public.marketplace_order_items as item
set payout_method_type = method.method_type,
    payout_provider = method.provider,
    payout_account_name = method.account_name,
    payout_account_number = method.account_number,
    payout_reference_number = method.reference_number,
    payout_method_snapshot_at = now(),
    payout_bank_name = case when method.method_type = 'bank' then method.provider else null end,
    payout_bank_account_number = case when method.method_type = 'bank' then method.account_number else null end,
    payout_bank_account_holder_name = case when method.method_type = 'bank' then method.account_name else null end,
    payout_bank_snapshot_at = case when method.method_type = 'bank' then now() else null end
from public.website_account_payout_methods as method
where item.seller_id = method.website_user_id
  and method.is_primary
  and item.status = 'payout_due'
  and item.payout_method_type is null;
