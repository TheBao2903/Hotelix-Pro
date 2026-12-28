import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, X, Send, Sparkles } from 'lucide-react';
import { hotelService } from '@/services/hotelService';
import { normalizeLang } from '@/i18n/localize';

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  isGreeting?: boolean;
}

interface AiChatWidgetProps {
  mode?: 'floating' | 'icon-button';
}

export const AiChatWidget: React.FC<AiChatWidgetProps> = ({ mode = 'floating' }) => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setMessages((prev) => {
      if (prev.length === 0) {
        return [{ role: 'assistant', content: t('ai.greeting'), isGreeting: true }];
      }
      if (prev.length === 1 && prev[0].isGreeting) {
        return [{ role: 'assistant', content: t('ai.greeting'), isGreeting: true }];
      }
      return prev;
    });
  }, [open, t, i18n.language]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextHistory: ChatTurn[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await hotelService.askConcierge({
        message: trimmed,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        lang: normalizeLang(i18n.language),
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            normalizeLang(i18n.language) === 'en'
              ? 'Our concierge is briefly busy. Please contact Front Desk at 0845 617 216.'
              : 'Trợ lý đang bận trong giây lát. Quý khách vui lòng liên hệ Lễ tân 0845 617 216.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = [t('ai.quickWifi'), t('ai.quickBreakfast'), t('ai.quickDining'), t('ai.quickTransfer')];
  const hasUserTurn = messages.some((m) => m.role === 'user');

  const panel = open && (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={t('ai.title')}
      className="fixed bottom-4 right-4 z-[70] w-[min(360px,calc(100vw-2rem))] rounded-xl border border-border-hairline bg-surface-card shadow-2xl overflow-hidden flex flex-col max-h-[min(520px,calc(100vh-6rem))] animate-sheet"
    >
      <div className="bg-primary text-white px-4 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-accent" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight truncate">{t('ai.title')}</p>
            <p className="text-xs text-white/80 truncate">{t('ai.subtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t('ai.closeAria')}
          className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-surface min-h-[220px]">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-primary text-white'
                  : 'bg-surface-card border border-border-hairline text-on-surface'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-lg bg-surface-card border border-border-hairline px-3.5 py-2 text-xs text-on-surface-muted">
              ...
            </div>
          </div>
        )}
      </div>

      {!hasUserTurn && (
        <div className="px-3 py-2 bg-surface-card border-t border-border-hairline flex flex-wrap gap-1.5">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="text-xs px-2.5 py-1.5 rounded-full border border-border-hairline bg-surface text-on-surface hover:text-primary hover:border-primary/40 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-2.5 bg-surface-card border-t border-border-hairline flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('ai.placeholder')}
          aria-label={t('ai.placeholder')}
          className="flex-1 min-w-0 rounded-md border border-border-hairline bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-muted focus:border-primary"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label={t('ai.sendAria')}
          className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-primary text-white hover:bg-primary-hover disabled:opacity-50 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );

  if (mode === 'icon-button') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t('guestQr.openConcierge')}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-accent transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
        </button>
        {panel}
      </>
    );
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('ai.title')}
          className="fixed bottom-4 right-4 z-40 w-12 h-12 rounded-full bg-primary text-white shadow-lg border border-accent/40 flex items-center justify-center hover:bg-primary-hover transition-transform active:scale-95"
        >
          <MessageCircle className="w-5 h-5 text-accent" />
        </button>
      )}
      {panel}
    </>
  );
};
