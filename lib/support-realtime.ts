export const SUPPORT_INBOX_REALTIME_EVENT = "mazaomarket:support-inbox-realtime";

export type SupportInboxRealtimeChange = {
  threadId?: string;
};

export function dispatchSupportInboxRealtimeChange(threadId?: string) {
  window.dispatchEvent(new CustomEvent<SupportInboxRealtimeChange>(SUPPORT_INBOX_REALTIME_EVENT, {
    detail: threadId ? { threadId } : {},
  }));
}
