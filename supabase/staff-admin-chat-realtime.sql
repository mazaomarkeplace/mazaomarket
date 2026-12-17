do $staff_admin_chat_realtime_prerequisite$
begin
  if to_regclass('public.staff_admin_conversations') is null
    or to_regclass('public.staff_admin_messages') is null
    or to_regclass('public.staff_admin_attachments') is null
    or to_regclass('public.staff_members') is null
    or to_regprocedure('private.is_admin()') is null then
    raise exception 'Apply the staff chat, staff management, and staff chat enhancements SQL before enabling staff chat Realtime.';
  end if;
end;
$staff_admin_chat_realtime_prerequisite$;

create or replace function public.broadcast_staff_admin_chat_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $broadcast_staff_admin_chat_change$
declare
  affected_conversation_id uuid;
  affected_message_id uuid;
  affected_staff_member_id bigint;
  affected_user_id uuid;
begin
  if tg_table_name = 'staff_admin_conversations' then
    if tg_op = 'DELETE' then
      affected_conversation_id := old.id;
      affected_staff_member_id := old.staff_member_id;
    else
      affected_conversation_id := new.id;
      affected_staff_member_id := new.staff_member_id;
    end if;
  elsif tg_table_name = 'staff_admin_messages' then
    if tg_op = 'DELETE' then
      affected_conversation_id := old.conversation_id;
    else
      affected_conversation_id := new.conversation_id;
    end if;
  else
    if tg_op = 'DELETE' then
      affected_message_id := old.message_id;
    else
      affected_message_id := new.message_id;
    end if;

    select message.conversation_id
    into affected_conversation_id
    from public.staff_admin_messages as message
    where message.id = affected_message_id;
  end if;

  if affected_staff_member_id is null and affected_conversation_id is not null then
    select conversation.staff_member_id
    into affected_staff_member_id
    from public.staff_admin_conversations as conversation
    where conversation.id = affected_conversation_id;
  end if;

  if affected_staff_member_id is not null then
    select member.user_id
    into affected_user_id
    from public.staff_members as member
    where member.id = affected_staff_member_id;
  end if;

  if affected_conversation_id is not null then
    perform realtime.send(
      payload := jsonb_build_object('conversation_id', affected_conversation_id),
      event := 'staff_chat_changed',
      topic := 'staff-admin-inbox-updates',
      private := true
    );

    if affected_user_id is not null then
      perform realtime.send(
        payload := jsonb_build_object('conversation_id', affected_conversation_id),
        event := 'staff_chat_changed',
        topic := 'staff-admin-user:' || affected_user_id::text,
        private := true
      );
    end if;
  end if;

  return null;
end;
$broadcast_staff_admin_chat_change$;

revoke all on function public.broadcast_staff_admin_chat_change()
  from public, anon, authenticated;
grant execute on function public.broadcast_staff_admin_chat_change()
  to service_role;

drop trigger if exists staff_admin_conversations_broadcast_insert_delete
  on public.staff_admin_conversations;
create trigger staff_admin_conversations_broadcast_insert_delete
  after insert or delete on public.staff_admin_conversations
  for each row
  execute function public.broadcast_staff_admin_chat_change();

drop trigger if exists staff_admin_conversations_broadcast_update
  on public.staff_admin_conversations;
create trigger staff_admin_conversations_broadcast_update
  after update of unread_by_admin, unread_by_staff, last_message_at,
    admin_cleared_at, staff_cleared_at
  on public.staff_admin_conversations
  for each row
  when (
    old.unread_by_admin is distinct from new.unread_by_admin
    or old.unread_by_staff is distinct from new.unread_by_staff
    or old.last_message_at is distinct from new.last_message_at
    or old.admin_cleared_at is distinct from new.admin_cleared_at
    or old.staff_cleared_at is distinct from new.staff_cleared_at
  )
  execute function public.broadcast_staff_admin_chat_change();

drop trigger if exists staff_admin_messages_broadcast_insert_delete
  on public.staff_admin_messages;
create trigger staff_admin_messages_broadcast_insert_delete
  after insert or delete on public.staff_admin_messages
  for each row
  execute function public.broadcast_staff_admin_chat_change();

drop trigger if exists staff_admin_messages_broadcast_update
  on public.staff_admin_messages;
create trigger staff_admin_messages_broadcast_update
  after update of message, sender_type, seen_by_admin_at, seen_by_staff_at,
    reply_to_message_id, reply_to_sender_type, reply_to_message
  on public.staff_admin_messages
  for each row
  when (
    old.message is distinct from new.message
    or old.sender_type is distinct from new.sender_type
    or old.seen_by_admin_at is distinct from new.seen_by_admin_at
    or old.seen_by_staff_at is distinct from new.seen_by_staff_at
    or old.reply_to_message_id is distinct from new.reply_to_message_id
    or old.reply_to_sender_type is distinct from new.reply_to_sender_type
    or old.reply_to_message is distinct from new.reply_to_message
  )
  execute function public.broadcast_staff_admin_chat_change();

drop trigger if exists staff_admin_attachments_broadcast_insert_delete
  on public.staff_admin_attachments;
create trigger staff_admin_attachments_broadcast_insert_delete
  after insert or delete on public.staff_admin_attachments
  for each row
  execute function public.broadcast_staff_admin_chat_change();

create or replace function private.can_receive_staff_admin_chat_updates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $can_receive_staff_admin_chat_updates$
  select case
    when realtime.topic() = 'staff-admin-inbox-updates'
      then private.is_admin()
    when realtime.topic() = 'staff-admin-user:' || (select auth.uid())::text
      then exists (
        select 1
        from public.staff_members as member
        where member.user_id = (select auth.uid())
          and member.status = 'active'
      )
    else false
  end;
$can_receive_staff_admin_chat_updates$;

revoke all on function private.can_receive_staff_admin_chat_updates()
  from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_receive_staff_admin_chat_updates()
  to authenticated;

drop policy if exists "Admins and staff can receive staff chat notifications"
  on realtime.messages;
create policy "Admins and staff can receive staff chat notifications"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() in ('staff-admin-inbox-updates', 'staff-admin-user:' || (select auth.uid())::text)
    and (select private.can_receive_staff_admin_chat_updates())
  );
