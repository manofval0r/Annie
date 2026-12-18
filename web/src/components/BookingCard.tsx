import { motion } from "framer-motion";
import { Check, ExternalLink, Lock } from "lucide-react";
import { CatBadge, type BadgeState } from "./CatBadge";

/**
 * Annie booking through a cinema's own website, in the background. Steps tick off as she goes. When the
 * page asks for payment she stops, and the card makes one thing plain: **she never pays. You do, on the
 * cinema's own page.** The card is a ticket: its stub is blank until the booking is real.
 */
export interface BookingCardProps {
  cinemaName: string;
  siteUrl: string;
  state: "running" | "asks" | "paying" | "booked" | "stopped";
  steps: Array<{ text: string; done: boolean }>;
  message: string;
  amount?: string;
  confirmation?: string;
  payUrl?: string;
}

const LOOK: Record<BookingCardProps["state"], { badge: BadgeState; label: string }> = {
  running: { badge: "busy", label: "Booking in the background" },
  asks: { badge: "wait", label: "She needs you" },
  paying: { badge: "wait", label: "Your turn to pay" },
  booked: { badge: "ok", label: "Booked" },
  stopped: { badge: "off", label: "Stopped. Nothing was paid" },
};

/** A pretend barcode: bars of different widths, the same for the same code. */
function bars(code: string) {
  let h = 7;
  for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: 34 }, () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return 1 + ((h >> 16) % 4);
  });
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export function BookingCard(p: BookingCardProps) {
  const link = p.payUrl && /^https:\/\//i.test(p.payUrl) ? p.payUrl : null;
  const look = LOOK[p.state];
  const current = p.state === "running" ? p.steps.findIndex((s) => !s.done) : -1;
  const done = p.state === "booked";
  const site = host(p.siteUrl);

  return (
    <article
      className={`mt-3 overflow-hidden rounded-[var(--a-r-card)] bg-[var(--a-card)] text-[var(--a-ink)] ring-1 ring-[var(--a-line)] ${p.state === "stopped" ? "opacity-70" : ""}`}
      aria-label={`${p.cinemaName}: ${look.label}`}
    >
      {/* The head of the ticket */}
      <div className={`px-4 py-4 text-white ${done ? "bg-gradient-to-br from-[#C7402F] to-[#7E1F2B]" : "bg-gradient-to-br from-[#9A6B1E] to-[#4E3410]"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-bold opacity-90">{site ? `Through ${site}` : "Through their website"}</div>
            <div className="mt-0.5 truncate text-[26px] font-black leading-[1.05] tracking-[-0.03em]">{p.cinemaName}</div>
          </div>
          {p.amount && <div className="shrink-0 text-[22px] font-black tracking-tight">{p.amount}</div>}
        </div>
      </div>

      {!done && (
        <div className="px-4 pb-4 pt-3">
          <CatBadge state={look.badge}>{look.label}</CatBadge>
          <ol className="mt-3 grid gap-0.5" aria-label="Steps">
            {p.steps.map((s, i) => (
              <li key={i} className={`flex min-h-[40px] items-center gap-3 text-[14.5px] font-bold ${s.done ? "text-[var(--a-ink)]" : "text-[var(--a-mute)]"}`}>
                <span
                  className={`relative grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${s.done ? "bg-[#2FB58A] text-[var(--a-on)]" : "ring-2 ring-inset ring-[var(--a-line)]"} ${i === current ? "animate-pulse ring-[var(--a-ink)]" : ""}`}
                  aria-hidden="true"
                >
                  {s.done && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
                      <Check className="h-3.5 w-3.5" strokeWidth={3.2} />
                    </motion.span>
                  )}
                </span>
                <span className="min-w-0 flex-1">{s.text}</span>
                <span className="sr-only">{s.done ? "Done" : i === current ? "In progress" : "Waiting"}</span>
              </li>
            ))}
          </ol>

          {p.message && <p className="mt-3 text-[14px] font-semibold leading-snug text-[var(--a-mute)]">{p.message}</p>}
          {p.state === "running" && <p className="mt-2 text-[13.5px] font-semibold text-[var(--a-mute)]">You can leave. She tells you when she needs you.</p>}
          {p.state === "asks" && <p className="mt-2 text-[13.5px] font-semibold text-[var(--a-mute)]">Answer her in the chat and she carries on.</p>}

          {p.state === "paying" && (
            <div className="mt-4 rounded-[var(--a-r-inner)] bg-[var(--a-mod)] p-4">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.2} />
                <div className="text-[14.5px] font-extrabold leading-snug">
                  Annie never pays. You do, on {site ? `${site}’s` : "the cinema’s"} own page.
                  <div className="mt-1 text-[13px] font-semibold text-[var(--a-mute)]">She chose the show and the seats and stopped before the payment. Your card details go to the cinema, never through her.</div>
                </div>
              </div>
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex min-h-[var(--a-hit)] items-center justify-center gap-2 rounded-full bg-[var(--a-inv)] px-5 text-[15px] font-black text-[var(--a-on)] transition-transform active:scale-[0.98]"
                >
                  Open the pay page <ExternalLink className="h-4 w-4" strokeWidth={2.4} />
                </a>
              ) : (
                <div className="mt-3 text-[13px] font-semibold text-[var(--a-mute)]">She couldn’t get a safe link to the pay page. Open {site || "the cinema’s site"} yourself.</div>
              )}
              <div className="mt-2 text-center text-[12.5px] font-semibold text-[var(--a-mute)]">When you have paid, tell her in the chat.</div>
            </div>
          )}
        </div>
      )}

      {/* The stub: blank until the booking is real */}
      <div className="relative border-t-[3px] border-dotted border-[var(--a-edge)]">
        <span className="absolute -left-[14px] -top-[15px] h-[27px] w-[27px] rounded-full bg-[var(--a-bg)]" aria-hidden="true" />
        <span className="absolute -right-[14px] -top-[15px] h-[27px] w-[27px] rounded-full bg-[var(--a-bg)]" aria-hidden="true" />
        <div className="flex items-center gap-4 px-4 py-4">
          <div className={`flex h-11 w-[132px] shrink-0 gap-[2px] overflow-hidden ${done ? "opacity-100" : "opacity-25"}`} aria-hidden="true">
            {bars(p.confirmation ?? "annie").map((w, i) => (
              <i key={i} className="block shrink-0 bg-[var(--a-ink)]" style={{ width: w }} />
            ))}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[17px] font-black">{p.confirmation ?? "Not booked yet"}</div>
            <div className="truncate text-[13px] font-semibold text-[var(--a-mute)]">{done ? "Keep this for the door" : p.cinemaName}</div>
          </div>
        </div>
      </div>
    </article>
  );
}
