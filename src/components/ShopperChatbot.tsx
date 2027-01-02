import { Send, Sparkles, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { formatINR } from '../lib/rulesEngine';
import type { CategoryKey, ItemNeedStatus, ShopperRequest } from '../types';

export interface ChatFormPatch {
  occasion?: string;
  budget?: number;
  styleWords?: string[];
  useColors?: string[];
  avoidColors?: string[];
  itemStatus?: Partial<Record<CategoryKey, ItemNeedStatus>>;
  ownedNote?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  formPatch?: ChatFormPatch | null;
  applied?: boolean;
}

interface ShopperChatbotProps {
  onApplyFormPatch: (patch: ChatFormPatch, openPlanner: boolean) => void;
  onOpenPlanner: () => void;
}

const DAILY_LIMIT = 10;
const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! Tell me the wedding or festive occasion, your budget, preferred style or colours, and which items you need (outfit, jewellery, footwear, bag). I can fill out "Find my look" for you or explain how SENSEL works.',
};

function summarizePatch(patch: ChatFormPatch): string[] {
  const parts: string[] = [];
  if (patch.occasion) parts.push(`Occasion: ${patch.occasion}`);
  if (patch.budget) parts.push(`Budget: ${formatINR(patch.budget)}`);
  if (patch.styleWords?.length) parts.push(`Style: ${patch.styleWords.join(', ')}`);
  if (patch.useColors?.length) parts.push(`Use colours: ${patch.useColors.join(', ')}`);
  if (patch.avoidColors?.length) parts.push(`Avoid colours: ${patch.avoidColors.join(', ')}`);
  if (patch.itemStatus) {
    const entries = Object.entries(patch.itemStatus)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    if (entries) parts.push(`Items: ${entries}`);
  }
  if (patch.ownedNote) parts.push(`Note: ${patch.ownedNote}`);
  return parts;
}

export function ShopperChatbot({
  onApplyFormPatch,
  onOpenPlanner,
}: ShopperChatbotProps) {
  const [open, setOpen] = useState(false);
  // Kept strictly in memory — never stored in localStorage, sessionStorage, or Firestore.
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [resting, setResting] = useState(false);
  const [remainingToday, setRemainingToday] = useState<number>(DAILY_LIMIT);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, resting]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending || resting) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed.slice(0, 500),
    };
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMsg.text, history: historyPayload }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        reply?: string;
        formPatch?: ChatFormPatch | null;
        openPlanner?: boolean;
        remainingToday?: number;
        resting?: boolean;
        error?: string;
      };

      if (typeof data.remainingToday === 'number') {
        setRemainingToday(Math.max(0, data.remainingToday));
      }

      if (!resp.ok || data.resting) {
        setResting(true);
        return;
      }

      const replyMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Tell me more about your occasion, budget, and style.',
        formPatch: data.formPatch || null,
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch {
      setResting(true);
    } finally {
      setSending(false);
    }
  };

  const handleApply = (msg: ChatMessage, goPlanner: boolean) => {
    if (!msg.formPatch) return;
    onApplyFormPatch(msg.formPatch, goPlanner);
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m)),
    );
    if (goPlanner) setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        className="chatbot-fab"
        aria-label="Open shopper help chat"
        onClick={() => setOpen(true)}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z" />
        </svg>
      </button>
    );
  }

  return (
    <section
      className="chatbot-panel"
      role="dialog"
      aria-label="SENSEL shopper help chat"
    >
      <div className="chatbot-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.2 }}>
              SENSEL Helper
            </div>
            <div style={{ fontSize: 11.5, opacity: 0.88 }}>
              Wedding &amp; festive look guide
            </div>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close help chat"
          onClick={() => setOpen(false)}
          style={{
            background: 'var(--surface-alt)',
            border: '1px solid var(--border)',
            color: 'var(--ink)',
            width: 34,
            height: 34,
            borderRadius: 999,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>
      </div>

      <div className="chatbot-notice">
        Please don&apos;t share personal details (name, phone, email, or address). Messages are
        processed by Google&apos;s AI and are not stored by SENSEL.
      </div>

      <div className="chatbot-messages">
        {messages.map((msg) => {
          const patchSummary = msg.formPatch ? summarizePatch(msg.formPatch) : [];
          return (
            <React.Fragment key={msg.id}>
              <div className={`chatbot-bubble ${msg.role}`}>{msg.text}</div>
              {msg.formPatch && patchSummary.length > 0 && (
                <div className="chatbot-patch-card">
                  <div style={{ fontWeight: 600, color: 'var(--brand)' }}>
                    Ready to fill &ldquo;Find my look&rdquo;
                  </div>
                  <div style={{ color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                    {patchSummary.join(' · ')}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 34, padding: '5px 11px', fontSize: 12.5 }}
                      onClick={() => handleApply(msg, true)}
                    >
                      {msg.applied ? 'Applied — open planner' : 'Fill & open Find my look'}
                    </button>
                    {!msg.applied && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 34, padding: '5px 10px', fontSize: 12.5 }}
                        onClick={() => handleApply(msg, false)}
                      >
                        Fill form
                      </button>
                    )}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {sending && (
          <div className="chatbot-bubble assistant" style={{ color: 'var(--ink-muted)' }}>
            Thinking…
          </div>
        )}

        {resting && (
          <div className="chatbot-rest-card">
            <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
              Chat is resting, please use Find my look
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => {
                setOpen(false);
                onOpenPlanner();
              }}
            >
              Find my look
            </button>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      <form className="chatbot-form" onSubmit={(e) => void handleSend(e)}>
        <input
          type="text"
          className="text-input"
          aria-label="Ask about occasion, budget, style, or how to use SENSEL"
          placeholder={
            resting
              ? 'Chat is resting'
              : 'e.g. Sangeet look under ₹50,000, dance-friendly...'
          }
          maxLength={500}
          disabled={sending || resting}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          style={{ minHeight: 40, fontSize: 13.5 }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          aria-label="Send message"
          disabled={sending || resting || !input.trim()}
          style={{ minHeight: 40, padding: '0 12px' }}
        >
          <Send size={16} />
        </button>
      </form>

      <div className="chatbot-meta">
        <span>{remainingToday} of {DAILY_LIMIT} messages left today</span>
        <span>Not saved</span>
      </div>
    </section>
  );
}

export function mergeChatPatchIntoRequest(
  prev: ShopperRequest,
  patch: ChatFormPatch,
): ShopperRequest {
  const nextUse = patch.useColors ? patch.useColors : prev.useColors;
  const nextAvoid = patch.avoidColors ? patch.avoidColors : prev.avoidColors;
  const avoidSet = new Set(nextAvoid);
  return {
    ...prev,
    occasion: patch.occasion || prev.occasion,
    budget:
      typeof patch.budget === 'number'
        ? Math.max(5000, Math.min(500000, patch.budget))
        : prev.budget,
    styleWords: patch.styleWords ? patch.styleWords : prev.styleWords,
    useColors: nextUse.filter((c) => !avoidSet.has(c)),
    avoidColors: nextAvoid,
    itemStatus: patch.itemStatus
      ? { ...prev.itemStatus, ...patch.itemStatus }
      : prev.itemStatus,
    ownedNote: patch.ownedNote !== undefined ? patch.ownedNote : prev.ownedNote,
  };
}
