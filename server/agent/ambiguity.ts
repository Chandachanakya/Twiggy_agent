export interface AmbiguityResult {
  ambiguous: boolean;
  question?: string;
}

const SPECIFIC_FOOD_OR_ACTION_RE =
  /\b(dosa|idli|vada|biryani|paneer|chicken|mutton|fish|prawn|egg|rice|noodle|fried rice|curry|roti|naan|paratha|dal|thali|chaat|burger|pizza|pasta|salad|bowl|dessert|sweet|cake|gulab|jamun|halwa|ice cream|kulfi|south indian|north indian|chinese|street food|healthy|seafood|desserts?|jain|vegan|veg|vegetarian|nonveg|non-veg|spicy|mild|light|sweet|budget|under|below|less than|minutes?|min|cart|preview|order id|ord_|cfm_|track|cancel|status|menu|restaurant|swap|replace|remove|clear|R\d{3}|D\d{4}|spice house|dosa junction|chaat hub|tadka|sweet express)\b/i;

const VAGUE_DISCOVERY_RE =
  /^(hi|hello|hey|help|hungry|i'?m hungry|something (nice|good|tasty|yummy|quick|new|random|different)|surprise me|anything|anything (good|nice)|whatever|order something|get me (something|food)|find me (something|food)|recommend something|what should i eat|suggest something|pick for me|you decide|dealer'?s choice)[.!?\s]*$/i;

const REFERENCELESS_MODIFICATION_RE =
  /^(make it (two|three|four|five|\d+)|double it|triple it|add (one|two|another|1|2) more|one more|two more|same again|same thing|order that|buy that|yes|ok|okay|confirm|go ahead|place it|do it|change it|swap it|remove it)[.!?\s]*$/i;

/**
 * Deterministically detects ambiguous or reference-less ordering requests before
 * calling the LLM so Genie asks exactly one clarifying question and never adds
 * items or previews an order prematurely.
 */
export function detectAmbiguousRequest(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  cartItemCount = 0,
  city?: string
): AmbiguityResult {
  const cleaned = message.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return {
      ambiguous: true,
      question: 'What kind of dish or cuisine are you in the mood for today?',
    };
  }

  const hasHistory = history.some((m) => m.content.trim().length > 0);
  const cityLabel = city ? ` in ${city}` : '';

  // Reference-less edits / confirmations without prior context or items in cart
  if (REFERENCELESS_MODIFICATION_RE.test(cleaned)) {
    const isConfirmWord = /^(yes|ok|okay|confirm|go ahead|place it|do it)[.!?\s]*$/i.test(cleaned);
    if (!hasHistory && cartItemCount === 0) {
      return {
        ambiguous: true,
        question: isConfirmWord
          ? 'There is no order preview to confirm yet. Which dish or restaurant would you like to start with?'
          : 'Which dish would you like me to adjust or add?',
      };
    }
    // In a multi-turn conversation or with items already in the cart, allow Genie to resolve context
    return { ambiguous: false };
  }

  // Explicitly vague discovery phrases
  if (VAGUE_DISCOVERY_RE.test(cleaned)) {
    return {
      ambiguous: true,
      question: `I'd be happy to find something great${cityLabel}—what cuisine, spice level, or price range are you craving?`,
    };
  }

  // Very short generic requests (<= 3 words) with no food/cuisine/action keywords and no prior context
  const wordCount = cleaned.split(' ').length;
  if (!hasHistory && wordCount <= 3 && !SPECIFIC_FOOD_OR_ACTION_RE.test(cleaned)) {
    return {
      ambiguous: true,
      question: `Could you share a bit more about what you'd like${cityLabel}—for example, a cuisine (South Indian, Biryani, Healthy, Desserts) or a target price?`,
    };
  }

  return { ambiguous: false };
}

/**
 * Checks whether prior assistant turns contain an explicit confirmation preview ID
 * before allowing place_order inside Genie orchestration.
 */
export function hasPriorPreviewInHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): boolean {
  return history.some((m) => m.role === 'assistant' && /\bcfm_[A-Za-z0-9_-]{6,}\b/.test(m.content));
}

const NEGATION_OR_CHANGE_RE =
  /\b(no|nope|nah|not|don'?t|do not|never|never mind|nevermind|cancel|abort|stop|wait|hold on|hold up|change|swap|replace|remove|delete|add|modify|update|instead|different|without)\b/i;

const EXPLICIT_CONFIRM_RE =
  /\b(yes|yeah|yep|yup|confirm|confirmed|go ahead|place (?:it|the order|my order|order)|proceed|approve|approved|submit|finalize|book it|order it|do it|looks good|sounds good|cfm_[A-Za-z0-9_-]{6,})\b/i;

/**
 * Checks whether the current user message explicitly confirms placing the
 * previously previewed order (and contains no negation, cancellation, or edit request).
 */
export function isExplicitConfirmationMessage(message: string): boolean {
  const cleaned = message.trim().replace(/\s+/g, ' ');
  if (!cleaned) return false;
  if (cleaned.endsWith('?')) return false;
  if (NEGATION_OR_CHANGE_RE.test(cleaned)) return false;
  return EXPLICIT_CONFIRM_RE.test(cleaned);
}
