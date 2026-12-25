import { useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import type { ChatTurn, OrderPreview, UserProfile } from '../types.ts';

interface GenieViewProps {
  profile: UserProfile;
  turns: ChatTurn[];
  busy: boolean;
  error: string | null;
  onSendMessage: (message: string) => void;
  onReviewPreview: (preview: OrderPreview) => void;
}

const STARTER_PROMPTS = [
  'Find open restaurants near me and suggest a safe meal under my budget',
  'Show me the menu from the top-rated open restaurant',
  'What is currently in my cart?',
];

export function GenieView({
  profile,
  turns,
  busy,
  error,
  onSendMessage,
  onReviewPreview,
}: GenieViewProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || busy) return;
    setDraft('');
    onSendMessage(trimmed);
  };

  return (
    <section className="mx-auto max-w-4xl px-6 py-8 flex flex-col min-h-[calc(100vh-140px)]">
      <div className="pb-5 border-b border-[#E6E2DC]">
        <p className="text-xs text-[#66605A] mb-1">
          {profile.diet} · {profile.city} · Max ₹{profile.budget}
          {profile.allergens.length > 0 ? ` · No ${profile.allergens.join(', ')}` : ''}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1917]">
          Genie Assistant
        </h1>
      </div>

      <div className="flex-1 py-6 space-y-5">
        {turns.length === 0 && (
          <div className="space-y-4">
            <p className="text-sm text-[#66605A] max-w-xl leading-relaxed">
              Ask for recommendations, swap dishes, adjust quantities, or preview an order. Genie
              checks your diet, allergens, budget, and restaurant hours on the server and always
              asks before placing an order.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs text-[#1B1917] hover:border-[#C2410C] hover:text-[#9A3412] transition-colors text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                turn.role === 'user'
                  ? 'bg-[#1B1917] text-white'
                  : 'bg-white border border-[#E6E2DC] text-[#1B1917]'
              }`}
            >
              {turn.content}
            </div>

            {turn.tool_calls && turn.tool_calls.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-[#66605A]">
                {turn.tool_calls.map((tc, i) => (
                  <span key={i}>
                    {tc.name}: {tc.summary ?? (tc.ok ? 'ok' : 'blocked')}
                  </span>
                ))}
              </div>
            )}

            {turn.preview && (
              <div className="mt-2.5 max-w-[85%] rounded-xl border border-[#C2410C]/40 bg-[#FFF8F4] p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Preview ready · ₹{turn.preview.total}</span>
                </div>
                <p className="text-xs text-[#1B1917]">{turn.preview.summary_for_user}</p>
                <button
                  type="button"
                  onClick={() => onReviewPreview(turn.preview!)}
                  className="rounded-lg bg-[#C2410C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9A3412]"
                >
                  Open Confirmation in Cart
                </button>
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="text-sm text-[#66605A]">Genie is checking restaurants and your cart...</div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="pt-4 border-t border-[#E6E2DC] flex items-center gap-3">
        <label className="flex-1">
          <span className="sr-only">Message Genie</span>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask for spicy veg biryani, swap a dish, or preview your cart"
            className="w-full rounded-lg border border-[#D8D3CA] bg-white px-4 py-3 text-sm text-[#1B1917]"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
}
