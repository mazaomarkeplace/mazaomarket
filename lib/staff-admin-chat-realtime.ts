export const STAFF_ADMIN_CHAT_REALTIME_EVENT = "mazaomarket:staff-admin-chat-realtime";

export type StaffAdminChatRealtimeChange = {
  conversationId?: string;
};

export function dispatchStaffAdminChatRealtimeChange(conversationId?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<StaffAdminChatRealtimeChange>(STAFF_ADMIN_CHAT_REALTIME_EVENT, {
    detail: conversationId ? { conversationId } : {},
  }));
}
