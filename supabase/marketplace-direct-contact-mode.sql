begin;

alter table public.marketplace_settings
  add column if not exists marketplace_transactions_disabled boolean not null default false,
  add column if not exists marketplace_contact_details_enabled boolean not null default false;

alter table public.website_accounts
  drop column if exists marketplace_contact_sharing_consent;

insert into public.marketplace_settings (id, marketplace_transactions_disabled, marketplace_contact_details_enabled)
values (true, false, false)
on conflict (id) do nothing;

notify pgrst, 'reload schema';

commit;
