import { describe, expect, it } from "vitest";
import { CHAT_HISTORY_LIMIT, CHAT_MESSAGE_LIMIT, chatRequestMessages, type ChatMsg } from "@/lib/chat-history";

describe("Cardi chat history", () => {
  it("leaves out empty replies and local error notices", () => {
    const messages: ChatMsg[] = [
      { role: "user", content: "What is QTc?" },
      { role: "assistant", content: "" },
      { role: "user", content: "Hello?" },
      { role: "assistant", content: "_Sorry — I couldn't reach the assistant._", failed: true },
      { role: "user", content: "Again" },
    ];
    expect(chatRequestMessages(messages)).toEqual([
      { role: "user", content: "What is QTc?" },
      { role: "user", content: "Hello?" },
      { role: "user", content: "Again" },
    ]);
  });

  it("keeps a long conversation and a long message within what the server accepts", () => {
    const messages: ChatMsg[] = Array.from({ length: 101 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }));
    const sent = chatRequestMessages(messages);
    expect(sent).toHaveLength(CHAT_HISTORY_LIMIT);
    expect(sent.at(-1)).toEqual({ role: "user", content: "m100" });
    expect(chatRequestMessages([{ role: "user", content: "x".repeat(CHAT_MESSAGE_LIMIT + 50) }])[0]?.content).toHaveLength(CHAT_MESSAGE_LIMIT);
  });
});
