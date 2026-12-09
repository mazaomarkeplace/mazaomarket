do $support_realtime_prerequisite$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'website_accounts'
      and column_name = 'order_status_channel_token'
  ) then
    raise exception 'Apply supabase/marketplace-order-status-realtime.sql before enabling support inbox Realtime.';
  end if;
end;
$support_realtime_prerequisite$;

create or replace function public.broadcast_support_inbox_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $broadcast_support_inbox_change$
declare
  affected_thread_id uuid;
  affected_message_id uuid;
  affected_user_id uuid;
  channel_token uuid;
begin
  if tg_table_name = 'support_threads' then
    if tg_op = 'DELETE' then
      affected_thread_id := old.id;
      affected_user_id := old.website_user_id;
    else
      affected_thread_id := new.id;
      affected_user_id := new.website_user_id;
    end if;
  elsif tg_table_name = 'support_messages' then
    if tg_op = 'DELETE' then
      affected_thread_id := old.thread_id;
    else
      affected_thread_id := new.thread_id;
    end if;

    select thread.website_user_id
    into affected_user_id
    from public.support_threads as thread
    where thread.id = affected_thread_id;
  else
    if tg_op = 'DELETE' then
      affected_message_id := old.message_id;
    else
      affected_message_id := new.message_id;
    end if;

    select message.thread_id
    into affected_thread_id
    from public.support_messages as message
    where message.id = affected_message_id;

    select thread.website_user_id
    into affected_user_id
    from public.support_threads as thread
    where thread.id = affected_thread_id;
  end if;

  if affected_user_id is not null then
    select account.order_status_channel_token
    into channel_token
    from public.website_accounts as account
    where account.id = affected_user_id;

    if channel_token is not null then
      perform realtime.send(
        payload := jsonb_build_object('thread_id', affected_thread_id),
        event := 'support_changed',
        topic := 'support-user:' || channel_token::text,
        private := false
      );
    end if;
  end if;

  perform realtime.send(
    payload := jsonb_build_object('thread_id', affected_thread_id),
    event := 'support_changed',
    topic := 'support-admin-inbox-updates',
    private := true
  );

  return null;
end;
$broadcast_support_inbox_change$;

revoke all on function public.broadcast_support_inbox_change()
  from public, anon, authenticated;
grant execute on function public.broadcast_support_inbox_change()
  to service_role;

drop trigger if exists support_threads_broadcast_insert_delete
  on public.support_threads;
create trigger support_threads_broadcast_insert_delete
  after insert or delete on public.support_threads
  for each row
  execute function public.broadcast_support_inbox_change();

drop trigger if exists support_threads_broadcast_update
  on public.support_threads;
create trigger support_threads_broadcast_update
  after update of status, unread_by_admin, unread_by_user, updated_at,
    last_message_at, hidden_by_user_at, internal_note
  on public.support_threads
  for each row
  when (
    old.status is distinct from new.status
    or old.unread_by_admin is distinct from new.unread_by_admin
    or old.unread_by_user is distinct from new.unread_by_user
    or old.updated_at is distinct from new.updated_at
    or old.last_message_at is distinct from new.last_message_at
    or old.hidden_by_user_at is distinct from new.hidden_by_user_at
    or old.internal_note is distinct from new.internal_note
  )
  execute function public.broadcast_support_inbox_change();

drop trigger if exists support_messages_broadcast_insert_delete
  on public.support_messages;
create trigger support_messages_broadcast_insert_delete
  after insert or delete on public.support_messages
  for each row
  execute function public.broadcast_support_inbox_change();

drop trigger if exists support_messages_broadcast_change
  on public.support_messages;
create trigger support_messages_broadcast_change
  after update of message, sender_type, hidden_by_user_at
  on public.support_messages
  for each row
  when (
    old.message is distinct from new.message
    or old.sender_type is distinct from new.sender_type
    or old.hidden_by_user_at is distinct from new.hidden_by_user_at
  )
  execute function public.broadcast_support_inbox_change();

drop trigger if exists support_attachments_broadcast_insert_delete
  on public.support_attachments;
create trigger support_attachments_broadcast_insert_delete
  after insert or delete on public.support_attachments
  for each row
  execute function public.broadcast_support_inbox_change();

create or replace function private.can_receive_support_inbox_updates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $can_receive_support_inbox_updates$
  select private.is_admin()
    or exists (
      select 1
      from public.staff_members as member
      join public.staff_member_roles as assignment
        on assignment.staff_member_id = member.id
      join public.staff_roles as role
        on role.id = assignment.role_id
      where member.user_id = (select auth.uid())
        and member.status = 'active'
        and 'customer_support' = any(role.permissions)
    );
$can_receive_support_inbox_updates$;

revoke all on function private.can_receive_support_inbox_updates()
  from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_receive_support_inbox_updates()
  to authenticated;

drop policy if exists "Support staff can receive inbox change notifications"
  on realtime.messages;
create policy "Support staff can receive inbox change notifications"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() = 'support-admin-inbox-updates'
    and (select private.can_receive_support_inbox_updates())
  );
