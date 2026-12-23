import type { ReactNode } from "react";
import { CardObject, type ObjectKind } from "./CardObject";
import { CatBadge, type BadgeState } from "./CatBadge";

/**
 * The top of a chat card, as the mockup draws it: a 3D object on the corner, the title, a state badge
 * and the one big figure. The card around it needs `relative mt-12` and must not clip, so the object
 * can stand above its edge.
 */
const OBJECT = { day: "calendar", reminder: "bell", mail: "mail", watch: "page", money: "coin", spend: "coin", search: "page", file: "page", list: "list", clock: "clock", sand: "sand" } as const satisfies Record<string, ObjectKind>;

/** "NGN" as "₦". */
const symbol = (code: string) => { try { return new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? code; } catch { return code; } };

export function CardTop({ scene, title, meta, figure, note, badge, codes, children }: {
  scene: keyof typeof OBJECT;
  title: string;
  meta?: string;
  figure?: string;
  note?: string;
  badge?: [BadgeState, string];
  /** What the object shows: the two currency codes on a coin, the day on a calendar. */
  codes?: [string, string];
  children?: ReactNode;
}) {
  // "6:00 PM" draws its PM small, as the mockup does.
  const big = figure?.match(/^(.*?)\s?(AM|PM|am|pm)$/);
  return (
    <div data-card-top className="relative px-5 pb-2 pt-5">
      <CardObject kind={OBJECT[scene]} extra={codes?.map(symbol)} />
      <h3 className="pr-[146px] text-[22px] font-extrabold leading-[1.15] tracking-[-0.3px] [overflow-wrap:anywhere]">{title}</h3>
      {meta && <p className="pr-[130px] text-[15px] font-semibold text-[var(--a-mute)]">{meta}</p>}
      {badge && <CatBadge state={badge[0]}>{badge[1]}</CatBadge>}
      {figure && (
        <div className="mb-[3px] mt-6 text-[56px] font-extrabold leading-none tracking-[-0.045em]">
          {big ? big[1] : figure}
          {big && <small className="ml-[5px] text-[0.42em] tracking-[-0.01em]">{big[2]}</small>}
        </div>
      )}
      {note && <p className="text-[15px] font-semibold text-[var(--a-mute)]">{note}</p>}
      {children}
    </div>
  );
}
