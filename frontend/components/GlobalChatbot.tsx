'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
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
  const [chatBootstrapping, setChatBootstrapping] = useState(false);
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

  useEffect(() => {
    if (!isOpen) return;

    let isCancelled = false;
    setChatBootstrapping(true);

    chatbotService.getHistory(activeTripId)
      .then((history) => {
        if (isCancelled) return;

        if (history.messages?.length) {
          setChatMessages(history.messages);
        } else {
          setChatMessages([buildWelcomeMessage(activeTripId)]);
        }
        setDecisionSummary(history.decision_summary || null);
      })
      .catch((error) => {
        if (isCancelled) return;
        logger.error('Failed to load global chatbot history', { component: 'GlobalChatbot', action: 'LOAD_HISTORY_ERROR' }, error);
        setChatMessages([buildWelcomeMessage(activeTripId)]);
      })
      .finally(() => {
        if (!isCancelled) setChatBootstrapping(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [isOpen, activeTripId]);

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
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-fuchsia-400" /> AI Travel Assistant
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {activeTripId ? 'Trip-aware mode enabled' : 'General planning mode'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleClearMemory}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-neutral-800 transition-colors"
                  aria-label="Clear chat memory"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-neutral-800 transition-colors"
                  aria-label="Close chatbot"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="h-[360px] overflow-y-auto p-3 space-y-3 bg-gradient-to-b from-neutral-950 to-neutral-900">
              {chatBootstrapping && (
                <div className="flex justify-start">
                  <div className="bg-neutral-800 border border-neutral-700 rounded-2xl px-3.5 py-2.5 text-sm text-neutral-300 inline-flex items-center gap-2">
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
                        ? 'bg-white text-black'
                        : 'bg-neutral-800 border border-neutral-700 text-neutral-100'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex justify-start">
                  <div className="bg-neutral-800 border border-neutral-700 rounded-2xl px-3.5 py-2.5 text-sm text-neutral-300 inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Thinking...
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {decisionSummary && (
              <div className="px-3 py-2 border-t border-neutral-800 bg-neutral-950/70 space-y-2">
                <p className="text-[11px] text-neutral-500 uppercase tracking-wider">Saved trip decisions</p>
                <div className="flex flex-wrap gap-1.5">
                  {decisionSummary.budget_notes && (
                    <span className="text-[11px] px-2 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-200">
                      Budget noted
                    </span>
                  )}
                  {(decisionSummary.must_visit || []).slice(0, 2).map((item) => (
                    <span key={`must-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-200">
                      Must visit: {item}
                    </span>
                  ))}
                  {(decisionSummary.avoid || []).slice(0, 2).map((item) => (
                    <span key={`avoid-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-rose-500/10 border border-rose-400/30 text-rose-200">
                      Avoid: {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="px-3 pt-3 pb-2 border-t border-neutral-800 bg-neutral-950/80">
              <div className="flex flex-wrap gap-2 mb-3">
                {chatSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => handleChatSend(suggestion)}
                    disabled={chatLoading || chatBootstrapping}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-white transition-colors disabled:opacity-50"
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
                  className="w-full bg-neutral-800 border border-neutral-700 text-white text-sm placeholder-neutral-600 rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-neutral-500 transition-colors"
                  disabled={chatLoading || chatBootstrapping}
                />
                <button
                  onClick={() => handleChatSend()}
                  disabled={chatLoading || chatBootstrapping || !chatInput.trim()}
                  className="inline-flex items-center justify-center bg-white text-black px-3.5 py-2.5 rounded-xl text-sm font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-50"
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
        className="fixed bottom-6 right-4 sm:right-6 z-50 w-14 h-14 rounded-full bg-white text-black border border-neutral-300 shadow-xl hover:scale-[1.03] transition-transform flex items-center justify-center relative"
        aria-label="Toggle AI chatbot"
      >
        <MessageCircle className="w-6 h-6" />
        {/* Pulsing orange indicator when a session is in progress */}
        {chatMessages.length > 1 && !isOpen && (
          <span className="absolute top-1 right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C05C38] opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#C05C38]" />
          </span>
        )}
      </button>
    </>
  );
}
