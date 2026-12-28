begin;

alter table public.website_accounts
  add column if not exists account_type_change_request_unlocked boolean not null default false;

create or replace function private.consume_website_account_type_change_request_permission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $consume_website_account_type_change_request_permission$
begin
  update public.website_accounts
  set account_type_change_request_unlocked = false
  where id = new.website_user_id
    and account_type = new.current_account_type
    and is_active = true
    and account_type_change_request_unlocked = true;

  if not found then
    raise exception 'Account type change requests are not currently enabled for your account.'
      using errcode = '42501';
  end if;
  return new;
end;
$consume_website_account_type_change_request_permission$;

revoke all on function private.consume_website_account_type_change_request_permission()
  from public, anon, authenticated;
drop trigger if exists consume_website_account_type_change_request_permission
  on public.website_account_type_change_requests;
create trigger consume_website_account_type_change_request_permission
before insert on public.website_account_type_change_requests
for each row execute function private.consume_website_account_type_change_request_permission();

create or replace function private.prevent_account_type_change_unlock_with_pending_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $prevent_account_type_change_unlock_with_pending_request$
begin
  if new.account_type_change_request_unlocked and exists (
    select 1
    from public.website_account_type_change_requests as change_request
    where change_request.website_user_id = new.id
      and change_request.status = 'pending'
  ) then
    raise exception 'A pending account type change request already exists.'
      using errcode = '22023';
  end if;
  return new;
end;
$prevent_account_type_change_unlock_with_pending_request$;

revoke all on function private.prevent_account_type_change_unlock_with_pending_request()
  from public, anon, authenticated;
drop trigger if exists prevent_account_type_change_unlock_with_pending_request
  on public.website_accounts;
create trigger prevent_account_type_change_unlock_with_pending_request
before update of account_type_change_request_unlocked on public.website_accounts
for each row execute function private.prevent_account_type_change_unlock_with_pending_request();

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Account type change requests are not currently enabled for your account.', 'Kwa sasa akaunti yako hairuhusiwi kuomba kubadilisha aina ya akaunti.'),
  ('A pending account type change request already exists.', 'Ombi la kubadilisha aina ya akaunti linasubiri kupitiwa.')
on conflict (lower(btrim(english_phrase)))
do nothing;

notify pgrst, 'reload schema';

commit;
