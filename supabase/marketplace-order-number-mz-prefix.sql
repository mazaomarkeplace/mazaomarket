begin;

create or replace function public.normalize_marketplace_order_number_prefix()
returns trigger
language plpgsql
set search_path = ''
as $normalize_marketplace_order_number_prefix$
begin
  if new.control_number ~ '^MM-[0-9A-F]{12}$' then
    new.control_number := 'MZ-' || substring(new.control_number from 4);
  end if;
  return new;
end;
$normalize_marketplace_order_number_prefix$;

drop trigger if exists normalize_marketplace_order_number_prefix on public.marketplace_orders;
create trigger normalize_marketplace_order_number_prefix
before insert on public.marketplace_orders
for each row
execute function public.normalize_marketplace_order_number_prefix();

revoke all on function public.normalize_marketplace_order_number_prefix() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
