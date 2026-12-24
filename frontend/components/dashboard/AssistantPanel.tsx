'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageCircle, Map, RotateCcw, Send, Sparkles } from 'lucide-react';
import { chatbotService, ChatbotMessage } from '@/lib/chatbot-service';
import { logger } from '@/lib/logger';
import { ChatMarkdown } from '@/components/ChatMarkdown';

const DEFAULT_SUGGESTIONS = ['Give me a quick day plan', 'How can I reduce costs?', 'Best local food to try?', 'What should I pack?'];

function welcome(tripName?: string): ChatbotMessage {
  return {
    role: 'assistant',
    content: tripName
      ? `Hi! Ask me anything about ${tripName}: changes to the plan, budget trade-offs, routes, food or packing.`
      : 'Hi! I’m your travel assistant. Ask about destinations, itinerary ideas, budgets, routes, food or packing.',
  };
}

interface AssistantPanelProps {
  tripId?: string;
  tripName?: string;
  userInitials: string;
  /** Content of the "Trips" tab (the trip picker). */
  tripsTab: React.ReactNode;
  /** A question to ask as soon as the conversation has loaded; a new id asks again. */
  prompt?: { id: number; text: string };
}

/** Chat with the travel assistant. Remembers history per trip on the server. */
export function AssistantPanel({ tripId, tripName, userInitials, tripsTab, prompt }: AssistantPanelProps) {
  const [tab, setTab] = useState<'chat' | 'trips'>('chat');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatbotMessage[]>([welcome(tripName)]);
  const [suggestions, setSuggestions] = useState(DEFAULT_SUGGESTIONS);
  const [failed, setFailed] = useState<{ text: string; previous: ChatbotMessage[]; reason: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const tripRef = useRef(tripId ?? null);
  useEffect(() => {
    tripRef.current = tripId ?? null;
  }, [tripId]);

  const history = useQuery({
    queryKey: ['chat-history', tripId ?? null],
    queryFn: () => chatbotService.getHistory(tripId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  // Reset the conversation whenever the trip (or its loaded history) changes.
  const seedKey = `${tripId ?? ''}:${history.status}:${history.dataUpdatedAt}`;
  const [seededFor, setSeededFor] = useState('');
  if (seedKey !== seededFor && !history.isLoading) {
    setSeededFor(seedKey);
    setMessages(history.data?.messages?.length ? history.data.messages : [welcome(tripName)]);
    setSuggestions(DEFAULT_SUGGESTIONS);
    setFailed(null);
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, sending, tab]);

  const busy = sending || history.isLoading;

  // `base` is the conversation before this question; a retry passes the one from the failed try.
  const send = async (preset?: string, base: ChatbotMessage[] = messages) => {
    const text = (preset ?? input).trim();
    if (!text || busy) return;
    const previous = base;
    const sentFor = tripId ?? null;
    setFailed(null);
    setInput('');
    setMessages([...previous, { role: 'user', content: text }]);
    setSending(true);
    try {
      const response = await chatbotService.sendMessage({ message: text, trip_id: tripId, conversation_history: previous.slice(-12) });
      const reply: ChatbotMessage = { role: 'assistant', content: response.reply || 'I couldn’t come up with an answer. Try rephrasing the question.' };
      // Write to the cache of the trip this was asked in: the panel re-seeds from it, so a reply
      // that arrives after switching trips lands in its own conversation, not the open one.
      queryClient.setQueryData(['chat-history', sentFor], (old: object | undefined) => ({
        ...(old ?? {}),
        messages: [...previous.filter((m) => !(m.role === 'assistant' && m.content === welcome(tripName).content)), { role: 'user', content: text }, reply],
      }));
      if (response.suggestions?.length && tripRef.current === sentFor) setSuggestions(response.suggestions.slice(0, 4));
    } catch (error) {
      logger.error('Assistant request failed', { component: 'AssistantPanel', action: 'CHAT_ERROR' }, error);
      // Keep the question on screen and offer to send it again; nothing typed is lost.
      if (tripRef.current === sentFor) {
        const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
        setFailed({
          text,
          previous,
          reason: typeof detail === 'string' ? detail : 'The assistant didn’t answer. Check your connection and try again.',
        });
      }
    } finally {
      setSending(false);
    }
  };

  // Ask the question Home was opened with, once, after the history has loaded.
  const askedPrompt = useRef<number | null>(null);
  useEffect(() => {
    if (!prompt || askedPrompt.current === prompt.id || busy) return;
    askedPrompt.current = prompt.id;
    void send(prompt.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send reads the current messages; re-running on it would ask twice.
  }, [prompt, busy]);

  const clear = async () => {
    if (busy) return;
    setSending(true);
    try {
      await chatbotService.clearHistory(tripId);
      queryClient.setQueryData(['chat-history', tripId ?? null], (old: object | undefined) => ({ ...(old ?? {}), messages: [] }));
      setMessages([welcome(tripName)]);
      setSuggestions(DEFAULT_SUGGESTIONS);
    } catch (error) {
      logger.error('Failed to clear assistant history', { component: 'AssistantPanel' }, error);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-white max-md:bg-canvas md:rounded-2xl md:shadow-[0_8px_30px_rgb(0_0_0/.08),0_0_0_1px_rgb(0_0_0/.04)]" aria-label="Travel assistant">
      <div className="flex items-center justify-between px-4 pt-2 max-md:justify-end md:pt-4">
        <h2 className="text-[15px] font-medium max-md:sr-only">WandrAI assistant</h2>
        <button type="button" onClick={clear} disabled={busy} className="-mr-2 flex h-10 items-center gap-1.5 rounded-lg px-2 text-[13px] text-muted md:mr-0 md:h-auto md:py-1 md:text-xs hover:bg-fog hover:text-ink disabled:opacity-50" title="Clear this conversation">
          <RotateCcw className="h-3.5 w-3.5" /> Clear
        </button>
      </div>
      <div className="mt-3 hidden gap-1 px-4 md:flex" role="tablist">
        {([['chat', 'Chat', MessageCircle], ['trips', 'Trips', Map]] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs ${tab === key ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'trips' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{tripsTab}</div>
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
            {history.isLoading && <p className="flex items-center gap-2 text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading conversation…</p>}
            {messages.map((m, i) => m.role === 'user' ? (
              <div key={i}>
                <p className="flex items-center justify-end gap-2 text-xs font-medium">You <span className="grid h-6 w-6 place-items-center rounded-full bg-forest text-[10px] text-white">{userInitials}</span></p>
                <p className="ml-auto mt-1.5 w-fit max-w-[90%] whitespace-pre-wrap rounded-xl bg-fog px-3.5 py-2.5 leading-relaxed text-ink/85 max-md:rounded-[18px] max-md:rounded-br-md max-md:bg-ink max-md:text-white">{m.content}</p>
              </div>
            ) : (
              <div key={i}>
                <p className="flex items-center gap-2 text-xs font-medium"><span className="grid h-6 w-6 place-items-center rounded-full border border-line text-signal"><Sparkles className="h-3 w-3" /></span> WandrAI</p>
                <div className="mt-1.5 w-fit max-w-[95%] rounded-xl bg-fog px-3.5 py-2.5 leading-relaxed text-ink/85 max-md:rounded-[18px] max-md:rounded-bl-md max-md:bg-white max-md:shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)]"><ChatMarkdown text={m.content} /></div>
              </div>
            ))}
            {sending && <p className="flex items-center gap-2 text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</p>}
            {failed && !sending && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                <p>{failed.reason}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => { setMessages(failed.previous); void send(failed.text, failed.previous); }}
                    className="h-10 rounded-full bg-signal px-4 text-[13px] font-medium text-white md:h-auto md:px-3 md:py-1 md:text-xs hover:bg-signal-hover">
                    Try again
                  </button>
                  <button type="button" onClick={() => { setMessages(failed.previous); setInput(failed.text); setFailed(null); }}
                    className="h-10 rounded-full border border-red-200 px-4 text-[13px] font-medium md:h-auto md:px-3 md:py-1 md:text-xs text-red-800 hover:bg-white">
                    Edit question
                  </button>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-line px-4 pb-4 pt-3 max-md:border-0 max-md:pt-1">
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar max-md:-mx-4 max-md:px-4 max-md:py-1.5">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={busy} className="h-10 shrink-0 rounded-full border border-line px-3.5 text-[13px] text-ink/70 max-md:border-0 max-md:bg-white max-md:text-ink max-md:shadow-[0_2px_8px_-2px_rgba(17,17,17,0.1)] md:h-auto md:px-2.5 md:py-1 md:text-xs hover:bg-fog hover:text-ink disabled:opacity-50">{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 rounded-xl border border-line py-1.5 pl-3.5 pr-1.5 focus-within:border-ink max-md:rounded-full max-md:border-transparent max-md:bg-white max-md:pl-4 max-md:shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)]">
              <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} placeholder={tripName ? `Ask about ${tripName}…` : 'Ask anything about travel…'} aria-label="Message the assistant" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted focus:ring-0" />
              <button type="submit" disabled={busy || !input.trim()} aria-label="Send message" className="grid h-10 w-10 place-items-center rounded-lg md:h-8 md:w-8 bg-signal text-white hover:bg-signal-hover disabled:opacity-40 max-md:rounded-full max-md:bg-ink">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
