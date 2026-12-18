alter table public.marketplace_settings
  add column if not exists footer_contact_phone text not null default '',
  add column if not exists footer_contact_email text not null default '',
  add column if not exists footer_contact_updated_at timestamptz,
  add column if not exists footer_contact_updated_by uuid references public.profiles (id) on delete set null;

alter table public.marketplace_settings
  drop constraint if exists marketplace_settings_footer_contact_phone_check,
  drop constraint if exists marketplace_settings_footer_contact_email_check;

alter table public.marketplace_settings
  add constraint marketplace_settings_footer_contact_phone_check
    check (char_length(footer_contact_phone) <= 40),
  add constraint marketplace_settings_footer_contact_email_check
    check (char_length(footer_contact_email) <= 254);
