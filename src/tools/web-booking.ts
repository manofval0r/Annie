import type { BrowserStepTrace, InteractiveBrowseResult, InteractiveTaskOptions } from "./browser.js";
import type { CinemaEntry } from "./cinemas.js";

/**
 * Booking a cinema ticket through the cinema's own website, for cinemas with no agent.
 * Annie walks the site up to the pay page and stops. She never pays: the person says OK, and any
 * personal details or submit buttons need their approval first (the browser loop enforces both).
 * The result is a `web_booking` card: steps ticking over, a state, the amount, and a confirmation code only if the page shows one.
 */
export type WebBookingState = "running" | "asks" | "paying" | "booked" | "stopped";

export interface WebBookingStep {
  text: string;
  done: boolean;
}

export interface WebBookingCard {
  type: "web_booking";
  cinemaId: string;
  cinemaName: string;
  siteUrl: string;
  state: WebBookingState;
  steps: WebBookingStep[];
  message: string;
  amount?: string;
  confirmation?: string;
  pageTitle?: string;
  /** The pay page, for the person to open and pay themselves. Annie never enters card details. */
  payUrl?: string;
}

export function describeStep(step: BrowserStepTrace): string | null {
  const a = step.action;
  const page = step.title ? `“${step.title}”` : "the page";
  if (a.startsWith("goto:")) return `Opened ${a.slice(5)}`;
  if (/^(?:click|type|select)\[\d+\]:failed$/.test(a)) return `Could not ${a.split("[")[0]} on ${page}, trying another way`;
  if (a.startsWith("click[")) return `Chose an option on ${page}`;
  if (a.startsWith("type[")) return `Filled in a field on ${page}`;
  if (a.startsWith("select[")) return `Picked a value on ${page}`;
  if (a.startsWith("scroll:")) return `Looked further down ${page}`;
  return null;
}

const AMOUNT_RE = /(?:[₦$€£]|NGN|USD|EUR|GBP)\s?\d[\d,]*(?:\.\d{1,2})?/;
const CONFIRMATION_RE = /\b(?:reference|confirmation|booking)\s*(?:code|no\.?|number|id|ref)?\s*(?:is|:|#)?\s*([A-Z0-9][A-Z0-9-]{4,19})\b/i;

function findAmount(text: string): string | undefined {
  return text.match(AMOUNT_RE)?.[0].replace(/\s+/g, "");
}

function findConfirmation(text: string): string | undefined {
  // A real code mixes in at least one digit; "confirmed" and "number" are just words.
  for (const m of text.matchAll(new RegExp(CONFIRMATION_RE.source, "gi"))) {
    if (/\d/.test(m[1])) return m[1].toUpperCase();
  }
  return undefined;
}

export interface WebBookingInput {
  cinema: CinemaEntry;
  goal: string;
  browse: (startUrl: string, options: InteractiveTaskOptions & { onStep?: (trace: BrowserStepTrace[]) => void }) => Promise<InteractiveBrowseResult>;
  plan?: InteractiveTaskOptions["planNextAction"];
  browserOptions?: Partial<InteractiveTaskOptions>;
  onUpdate?: (card: WebBookingCard) => void;
  signal?: AbortSignal;
}

export async function runWebBooking(input: WebBookingInput): Promise<WebBookingCard> {
  const { cinema } = input;
  const siteUrl = cinema.siteUrl ?? "";
  const base = { type: "web_booking" as const, cinemaId: cinema.id, cinemaName: cinema.name, siteUrl };
  const toSteps = (trace: BrowserStepTrace[]): WebBookingStep[] =>
    trace.map(describeStep).filter((t): t is string => Boolean(t)).map((text) => ({ text, done: true }));

  const running = (trace: BrowserStepTrace[]): WebBookingCard => ({
    ...base,
    state: "running",
    steps: [...toSteps(trace), { text: "Working on the next step", done: false }],
    message: `Booking on ${cinema.name}'s website. You can leave; I will tell you when I need you.`,
  });
  input.onUpdate?.(running([]));

  let result: InteractiveBrowseResult;
  try {
    result = await input.browse(siteUrl, {
      ...input.browserOptions,
      planNextAction: input.plan ?? (async () => null),
      maxSteps: 10,
      signal: input.signal,
      onStep: (trace) => input.onUpdate?.(running(trace)),
    });
  } catch (err) {
    const stopped = input.signal?.aborted;
    return {
      ...base,
      state: "stopped",
      steps: [],
      message: stopped ? "Stopped. I did not book or pay anything." : `I could not finish this booking (${err instanceof Error ? err.message : "browser problem"}). Nothing was booked or paid.`,
    };
  }

  const steps = toSteps(result.steps);
  const page = result.title || result.domain;
  const answer = result.answer || "";
  const common = { ...base, pageTitle: result.title };

  if (result.status === "handoff" && (result.handoffReason === "payment_required" || result.handoffReason === "payment_button_blocked")) {
    const amount = findAmount(answer) ?? findAmount(result.title);
    return {
      ...common,
      state: "paying",
      steps: [...steps, { text: "Waiting for your OK to pay", done: false }],
      amount,
      payUrl: /^https:\/\//.test(result.url) ? result.url : undefined,
      message: `I got to the pay page${amount ? ` (${amount})` : ""} and stopped. I am waiting for your OK: open the pay page and pay yourself. I never enter card details.`,
    };
  }
  if (result.status === "handoff" && result.handoffReason === "approval_needed") {
    return {
      ...common,
      state: "asks",
      steps: [...steps, { text: "Needs your details or approval", done: false }],
      message: `The site is asking for personal details or a button press on “${page}”. I will not enter those without your OK. Tell me what to use.`,
    };
  }
  if (result.status === "completed") {
    const confirmation = findConfirmation(answer);
    if (confirmation) {
      return { ...common, state: "booked", steps, confirmation, message: `Booked. The confirmation code is ${confirmation}.` };
    }
    return {
      ...common,
      state: "stopped",
      steps,
      message: `I got to “${page}” but I cannot see a confirmation code, so I am not calling this booked. Nothing was paid.`,
    };
  }
  if (result.status === "max_steps") {
    return { ...common, state: "stopped", steps, message: `I ran out of steps before finishing. This is where I got to: “${page}”. Nothing was paid.` };
  }
  const why =
    result.handoffReason === "captcha_challenge"
      ? "The site wants a human check (a CAPTCHA), which I cannot do."
      : result.status === "requires_auth" || result.handoffReason === "sign_in_required"
        ? "The site needs you to sign in."
        : result.handoffReason === "blocked_navigation"
          ? "The site sent me somewhere I will not go."
          : "I could not carry on.";
  return { ...common, state: "stopped", steps, message: `${why} I stopped at “${page}”. Nothing was paid.` };
}
