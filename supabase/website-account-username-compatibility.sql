do $$
begin
  if to_regclass('public.website_accounts') is null then
    raise exception 'public.website_accounts does not exist; run the website account setup first.';
  end if;

  execute 'alter table public.website_accounts drop constraint if exists website_accounts_username_check';
  execute 'alter table public.website_accounts add constraint website_accounts_username_check check (username ~ ''^(MM|MZ)-[0-9]{4}$'')';

  if exists (
    select substring(username from 4)
    from public.website_accounts
    where username ~ '^(MM|MZ)-[0-9]{4}$'
    group by substring(username from 4)
    having count(*) > 1
  ) then
    raise exception 'Cannot enable the username transition: duplicate four-digit codes exist across MM and MZ usernames.';
  end if;

  execute 'create unique index if not exists website_accounts_username_code_unique on public.website_accounts ((substring(username from 4))) where username ~ ''^(MM|MZ)-[0-9]{4}$''';
end;
$$;
