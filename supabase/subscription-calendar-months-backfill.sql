begin;

with confirmed_subscriptions as (
  select
    subscription.id,
    (
      (
        subscription.starts_at at time zone 'Africa/Dar_es_Salaam'
      )
      + make_interval(months => subscription.months)
      - interval '1 day'
    ) at time zone 'Africa/Dar_es_Salaam' as calendar_expires_at
  from public.account_subscriptions as subscription
  where subscription.status = 'active'
    and subscription.starts_at is not null
    and subscription.paid_at is not null
),
recalculated_subscriptions as (
  select
    id,
    calendar_expires_at,
    case when calendar_expires_at > now() then 'active' else 'expired' end as calendar_status
  from confirmed_subscriptions
)
update public.account_subscriptions as subscription
set expires_at = recalculated.calendar_expires_at,
    status = recalculated.calendar_status
from recalculated_subscriptions as recalculated
where subscription.id = recalculated.id
  and (
    subscription.expires_at is distinct from recalculated.calendar_expires_at
    or subscription.status is distinct from recalculated.calendar_status
  );

commit;
