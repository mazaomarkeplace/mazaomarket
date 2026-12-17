do $admin_unread_counts_prerequisite$
begin
  if to_regclass('public.support_messages') is null
    or to_regclass('public.staff_admin_messages') is null then
    raise exception 'Apply the support inbox and staff admin chat SQL before enabling aggregated unread counts.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'support_messages'
      and column_name in ('thread_id', 'sender_type', 'seen_by_admin_at')
    group by table_name
    having count(*) = 3
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'staff_admin_messages'
      and column_name in ('conversation_id', 'sender_type', 'seen_by_admin_at')
    group by table_name
    having count(*) = 3
  ) then
    raise exception 'Apply the support inbox and staff chat read-receipt migrations before enabling aggregated unread counts.';
  end if;
end;
$admin_unread_counts_prerequisite$;

create or replace function public.get_support_admin_unread_counts(p_thread_ids uuid[])
returns table (thread_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = ''
as $get_support_admin_unread_counts$
  select requested.thread_id, count(message.id)::bigint
  from (
    select distinct unnest(coalesce(p_thread_ids, array[]::uuid[])) as thread_id
  ) as requested
  left join public.support_messages as message
    on message.thread_id = requested.thread_id
    and message.sender_type = 'user'
    and message.seen_by_admin_at is null
  group by requested.thread_id;
$get_support_admin_unread_counts$;

revoke all on function public.get_support_admin_unread_counts(uuid[])
  from public, anon, authenticated;
grant execute on function public.get_support_admin_unread_counts(uuid[])
  to service_role;

create or replace function public.get_staff_admin_chat_unread_counts(p_conversation_ids uuid[])
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = ''
as $get_staff_admin_chat_unread_counts$
  select requested.conversation_id, count(message.id)::bigint
  from (
    select distinct unnest(coalesce(p_conversation_ids, array[]::uuid[])) as conversation_id
  ) as requested
  left join public.staff_admin_messages as message
    on message.conversation_id = requested.conversation_id
    and message.sender_type = 'staff'
    and message.seen_by_admin_at is null
  group by requested.conversation_id;
$get_staff_admin_chat_unread_counts$;

revoke all on function public.get_staff_admin_chat_unread_counts(uuid[])
  from public, anon, authenticated;
grant execute on function public.get_staff_admin_chat_unread_counts(uuid[])
  to service_role;

notify pgrst, 'reload schema';
