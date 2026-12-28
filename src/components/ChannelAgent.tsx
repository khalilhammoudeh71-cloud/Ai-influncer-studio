import React, { useState, useRef } from "react";
import { Bot, ArrowUp, ChevronDown } from "lucide-react";
import { authFetch } from "../services/imageService";
import {
  channelActions,
  channelCommand,
  type ChannelCommand,
} from "../../shared/channelAgent";

type Turn = { role: "user" | "assistant"; text: string };
const examples = [
  "Help me connect my YouTube channel",
  "Find trending ideas with ways to earn",
  "Plan a faceless YouTube channel about weekend trips",
  "Draft short scripts for Instagram and TikTok",
  "Set up weekly publishing starting next Friday at 6 pm",
];
export default function ChannelAgent({
  initial,
  context,
  onApply,
  disabled,
}: {
  initial?: string;
  context: () => unknown;
  onApply: (c: ChannelCommand) => Promise<string>;
  disabled: boolean;
}) {
  const [open, toggle] = useState(initial !== undefined);
  const [input, type] = useState(initial || "");
  const [turns, update] = useState<Turn[]>([]);
  const [proposal, setProposal] = useState<ChannelCommand>();
  const [working, work] = useState(false);
  const [error, fail] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  function append(role: Turn["role"], text: string) {
    update((prev) => [...prev.slice(-19), { role, text }]);
    requestAnimationFrame(() => {
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    });
  }
  async function send() {
    const message = input.trim();
    if (!message || working || disabled) return;
    work(true);
    fail("");
    setProposal(undefined);
    try {
      const response = await authFetch("/api/series/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          context: context(),
          history: turns.slice(-6),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Could not reach Super Agent.");
      const command = channelCommand.parse(data);
      type("");
      append("user", message);
      append("assistant", command.reply);
      if (command.action !== "answer") setProposal(command);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      work(false);
    }
  }
  async function apply() {
    if (!proposal || working || disabled) return;
    work(true);
    fail("");
    try {
      const result = await onApply(proposal);
      setProposal(undefined);
      append("assistant", result);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Review your choices.");
    } finally {
      work(false);
    }
  }
  const paid =
    proposal &&
    ["draft", "retry", "research", "render"].includes(proposal.action);
  return (
    <section className="channel-assistant" aria-label="Channel Super Agent">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          toggle(!open);
          if (!open) requestAnimationFrame(() => box.current?.focus());
        }}
      >
        <Bot size={21} />
        Super Agent<span>{open ? "Hide chat" : "Ask me to do it"}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="space-y-3">
          {!turns.length && (
            <>
              <p>
                Tell me what you want to make. I can work on this draft, edit
                scenes and prepare your posting schedule.
              </p>
              <div className="flex flex-wrap gap-2">
                {examples.map((x) => (
                  <button
                    type="button"
                    className="text-left rounded-xl border border-white/15 px-3 py-2"
                    key={x}
                    onClick={() => {
                      type(x);
                      box.current?.focus();
                    }}
                  >
                    {x}
                  </button>
                ))}
              </div>
            </>
          )}
          <div ref={log} role="log" aria-live="polite">
            {turns.map((t, i) => (
              <p key={i}>
                <strong>{t.role === "user" ? "You" : "Super Agent"}</strong>{" "}
                {t.text}
              </p>
            ))}
          </div>
          {proposal && (
            <div className="space-y-2">
              <dl>
                {Object.entries(proposal)
                  .filter(([k]) => !["reply", "action"].includes(k))
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
                    </div>
                  ))}
              </dl>
              <button
                type="button"
                className="bg-amber-200 rounded-xl font-bold"
                disabled={disabled || working}
                onClick={apply}
              >
                {channelActions[proposal.action]}
                {paid ? " · uses credits" : ""}
              </button>
              <button
                type="button"
                className="p-3"
                disabled={working}
                onClick={() => {
                  setProposal(undefined);
                  append("assistant", "Proposal dismissed.");
                }}
              >
                Dismiss
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <textarea
              aria-label="Message Super Agent"
              ref={box}
              maxLength={2000}
              rows={2}
              value={input}
              disabled={working}
              placeholder="What should I do for this channel?"
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <button
              type="button"
              className="rounded-full bg-amber-200"
              disabled={working || disabled || !input.trim()}
              aria-label="Send to Super Agent"
              onClick={send}
            >
              <ArrowUp size={19} />
            </button>
          </div>
          <small role="status">
            {working
              ? "Working…"
              : "Chat uses credits. Review changes before applying. Publishing needs separate approval."}
          </small>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
