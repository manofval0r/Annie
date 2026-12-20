/**
 * One line under an action saying whether it really happened, so nobody has to guess. It is part of
 * the reply text, so web, app, Telegram and Discord all show it and history keeps it.
 */
type Card = { type?: string; state?: string; simulated?: boolean; venueType?: string } | undefined;

export function actionReceipt(a: { status: string; card?: Card; made?: "reminder" | "automation" | "watcher" | null; usedTools?: string[] }): string {
  const { status, card, made, usedTools = [] } = a;
  if (card?.type === "a2a" && card.venueType !== "external") return "Practice · no real seat or table is held";
  if (card?.type === "web_booking") return card.state === "booked" ? "Done · booked on the website" : "Not done · nothing has been booked";
  if (status === "awaiting_approval") return "Not done yet · waiting for your yes";
  if (status !== "completed" || !made) return "";
  return `Done · ${made === "reminder" ? (usedTools.includes("Google Calendar") ? "Google Calendar" : "Annie reminders") : "Autopilot"}`;
}
