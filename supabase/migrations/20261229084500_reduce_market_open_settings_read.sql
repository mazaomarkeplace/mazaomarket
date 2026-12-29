begin;

create or replace function private.is_market_open()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $market_open$
declare
  schedule_open_days smallint[];
  schedule_open_time time without time zone;
  schedule_close_time time without time zone;
  schedule_manually_closed boolean;
  local_now timestamp without time zone;
  local_day smallint;
  local_time time without time zone;
begin
  select settings.market_open_days,
         settings.market_open_time,
         settings.market_close_time,
         settings.market_manually_closed
    into schedule_open_days,
         schedule_open_time,
         schedule_close_time,
         schedule_manually_closed
    from public.marketplace_settings as settings
    where settings.id = true;

  if not found then
    return false;
  end if;

  if schedule_manually_closed then
    return false;
  end if;

  local_now := now() at time zone 'Africa/Dar_es_Salaam';
  local_day := extract(dow from local_now)::smallint;
  local_time := local_now::time;

  if schedule_open_time = schedule_close_time then
    return local_day = any(schedule_open_days);
  end if;

  if schedule_open_time < schedule_close_time then
    return local_day = any(schedule_open_days)
      and local_time >= schedule_open_time
      and local_time < schedule_close_time;
  end if;

  return (
      local_day = any(schedule_open_days)
      and local_time >= schedule_open_time
    ) or (
      ((local_day + 6) % 7)::smallint = any(schedule_open_days)
      and local_time < schedule_close_time
    );
end;
$market_open$;

commit;
