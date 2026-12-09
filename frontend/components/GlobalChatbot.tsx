'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { chatbotService, ChatbotMessage, ChatDecisionSummary } from '@/lib/chatbot-service';
import { logger } from '@/lib/logger';
import { MessageCircle, Send, Loader2, Sparkles, X, RotateCcw } from 'lucide-react';

const DEFAULT_SUGGESTIONS = [
  'Give me a quick day plan',
  'How can I reduce costs?',
  'Best local food to try?',
  'What should I pack?',
];

function buildWelcomeMessage(tripId?: string): ChatbotMessage {
  return {
    role: 'assistant',
    content: tripId
      ? 'Hi! I remember this trip. Ask for itinerary updates, budget tradeoffs, routes, food, or packing help.'
      : 'Hi! I am your AI travel assistant. Ask about itinerary ideas, budgeting, routes, food, and packing.',
  };
}

export default function GlobalChatbot() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatbotMessage[]>([buildWelcomeMessage()]);
  const [chatSuggestions, setChatSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const [decisionSummary, setDecisionSummary] = useState<ChatDecisionSummary | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const activeTripId = useMemo(() => {
    if (!pathname) return undefined;
    const match = pathname.match(/\/trips\/([^/]+)/);
    return match?.[1];
  }, [pathname]);

  useEffect(() => {
    if (!chatEndRef.current || !isOpen) return;
    chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading, isOpen]);

  const chatHistory = useQuery({
    queryKey: ['chat-history', activeTripId ?? null],
    queryFn: () => chatbotService.getHistory(activeTripId).catch((error) => {
      logger.error('Failed to load global chatbot history', { component: 'GlobalChatbot', action: 'LOAD_HISTORY_ERROR' }, error);
      throw error;
    }),
    enabled: isOpen,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const chatBootstrapping = chatHistory.isLoading;

  // Seed the conversation when history (or a load failure) arrives for this trip.
  const historyResult = chatHistory.data ?? (chatHistory.isError ? chatHistory.error : undefined);
  const [seededFrom, setSeededFrom] = useState<unknown>(undefined);
  if (historyResult && historyResult !== seededFrom) {
    setSeededFrom(historyResult);
    const history = chatHistory.data;
    setChatMessages(history?.messages?.length ? history.messages : [buildWelcomeMessage(activeTripId)]);
    setDecisionSummary(history?.decision_summary || null);
  }

  const handleClearMemory = async () => {
    if (chatLoading || chatBootstrapping) return;

    setChatLoading(true);
    try {
      await chatbotService.clearHistory(activeTripId);
      setChatMessages([buildWelcomeMessage(activeTripId)]);
      setChatSuggestions(DEFAULT_SUGGESTIONS);
      setDecisionSummary(null);
    } catch (error) {
      logger.error('Failed to clear global chatbot history', { component: 'GlobalChatbot', action: 'CLEAR_HISTORY_ERROR' }, error);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSend = async (presetMessage?: string) => {
    const messageToSend = (presetMessage ?? chatInput).trim();
    if (!messageToSend || chatLoading || chatBootstrapping) return;

    const history = [...chatMessages];
    const userMessage: ChatbotMessage = { role: 'user', content: messageToSend };

    setChatInput('');
    setChatMessages((prev) => [...prev, userMessage]);
    setChatLoading(true);

    try {
      const response = await chatbotService.sendMessage({
        message: messageToSend,
        trip_id: activeTripId,
        conversation_history: history.slice(-12),
      });

      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.reply || 'I could not generate a response right now.' },
      ]);

      if (response.suggestions?.length) {
        setChatSuggestions(response.suggestions.slice(0, 4));
      }
      setDecisionSummary(response.decision_summary || null);

      logger.info('Global chatbot response received', {
        component: 'GlobalChatbot',
        action: 'CHAT_RESPONSE',
      });
    } catch (error) {
      logger.error('Global chatbot request failed', { component: 'GlobalChatbot', action: 'CHAT_ERROR' }, error);
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'I hit a temporary issue while responding. Please try again.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <>
      {isOpen && (
        <div className="fixed bottom-24 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-[420px] max-w-[420px] z-50">
          <div className="overflow-hidden rounded-[24px] border border-black/10 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <MessageCircle className="h-4 w-4" /> AI Travel Assistant
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {activeTripId ? 'Trip-aware mode enabled' : 'General planning mode'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleClearMemory}
                  className="rounded-lg p-1.5 text-muted transition-colors hover:bg-fog hover:text-ink"
                  aria-label="Clear chat memory"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg p-1.5 text-muted transition-colors hover:bg-fog hover:text-ink"
                  aria-label="Close chatbot"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="h-[360px] space-y-3 overflow-y-auto bg-fog p-3">
              {chatBootstrapping && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-neutral-600">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading memory...
                  </div>
                </div>
              )}

              {chatMessages.map((msg, index) => (
                <div
                  key={`${msg.role}-${index}`}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-signal text-ink'
                        : 'border border-black/10 bg-white text-ink'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-neutral-600">
                    <Loader2 className="w-4 h-4 animate-spin" /> Thinking...
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {decisionSummary && (
              <div className="space-y-2 border-t border-black/10 bg-white px-3 py-2">
                <p className="text-[11px] uppercase tracking-wider text-muted">Saved trip decisions</p>
                <div className="flex flex-wrap gap-1.5">
                  {decisionSummary.budget_notes && (
                    <span className="rounded-full border border-black/10 bg-signal/20 px-2 py-1 text-[11px] text-ink">
                      Budget noted
                    </span>
                  )}
                  {(decisionSummary.must_visit || []).slice(0, 2).map((item) => (
                    <span key={`must-${item}`} className="rounded-full border border-black/10 bg-white px-2 py-1 text-[11px] text-ink">
                      Must visit: {item}
                    </span>
                  ))}
                  {(decisionSummary.avoid || []).slice(0, 2).map((item) => (
                    <span key={`avoid-${item}`} className="rounded-full border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700">
                      Avoid: {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-black/10 bg-white px-3 pb-2 pt-3">
              <div className="flex flex-wrap gap-2 mb-3">
                {chatSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => handleChatSend(suggestion)}
                    disabled={chatLoading || chatBootstrapping}
                    className="rounded-full border border-black/10 px-2.5 py-1 text-[11px] font-medium text-neutral-600 transition-colors hover:bg-fog hover:text-ink disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-1"><Sparkles className="w-3 h-3" /> {suggestion}</span>
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleChatSend()}
                  placeholder="Ask about your trip..."
                  className="w-full rounded-xl border border-black/10 bg-fog px-3.5 py-2.5 text-sm text-ink placeholder:text-neutral-400 focus:border-ink focus:outline-none"
                  disabled={chatLoading || chatBootstrapping}
                />
                <button
                  onClick={() => handleChatSend()}
                  disabled={chatLoading || chatBootstrapping || !chatInput.trim()}
                  className="inline-flex items-center justify-center rounded-xl bg-signal px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-signal-hover disabled:opacity-50"
                  aria-label="Send message"
                >
                  {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-20 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-ink bg-ink text-white shadow-xl transition-transform hover:scale-[1.03] sm:bottom-6 sm:right-6"
        aria-label="Toggle AI chatbot"
      >
        <MessageCircle className="w-6 h-6" />
        {/* Activity indicator when a session is in progress */}
        {chatMessages.length > 1 && !isOpen && (
          <span className="absolute top-1 right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-signal opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-signal" />
          </span>
        )}
      </button>
    </>
  );
}
