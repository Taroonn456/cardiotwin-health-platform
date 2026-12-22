export type ChatMsg = { role: "user" | "assistant"; content: string; failed?: boolean };

export const CHAT_HISTORY_LIMIT = 40;
export const CHAT_MESSAGE_LIMIT = 8000;

/**
 * The messages to send with the next question. Empty replies and local error
 * notices are left out, and the list is kept within what the server accepts,
 * so one failed or very long exchange cannot break every later question.
 */
export function chatRequestMessages(messages: ChatMsg[]): { role: "user" | "assistant"; content: string }[] {
  return messages
    .filter((m) => !m.failed && m.content.trim().length > 0)
    .slice(-CHAT_HISTORY_LIMIT)
    .map((m) => ({ role: m.role, content: m.content.slice(0, CHAT_MESSAGE_LIMIT) }));
}
