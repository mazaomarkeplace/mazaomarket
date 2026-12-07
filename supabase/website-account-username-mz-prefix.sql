do $$
begin
  if to_regclass('public.website_accounts') is null then
    raise exception 'public.website_accounts does not exist; run the website account setup first.';
  end if;

  if exists (
    select 1
    from public.website_accounts as old_account
    join public.website_accounts as existing_account
      on existing_account.username = 'MZ-' || substring(old_account.username from 4)
      and existing_account.id <> old_account.id
    where old_account.username ~ '^MM-[0-9]{4}$'
  ) then
    raise exception 'Cannot migrate usernames: an MZ username already exists for an account with the same four digits.';
  end if;

  execute 'alter table public.website_accounts drop constraint if exists website_accounts_username_check';

  update public.website_accounts
  set username = 'MZ-' || substring(username from 4)
  where username ~ '^MM-[0-9]{4}$';

  execute 'drop index if exists public.website_accounts_username_code_unique';

  execute 'alter table public.website_accounts add constraint website_accounts_username_check check (username ~ ''^MZ-[0-9]{4}$'')';
end;
$$;
