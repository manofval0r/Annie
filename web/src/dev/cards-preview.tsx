// Dev only (/cards.html): every chat card with sample data, to check them against the mockup.
import "@fontsource-variable/nunito";
import "../index.css";
import { useState } from "react";
import { AttachButton, Chips, accept, type Pick } from "../components/AttachTray";
import { createRoot } from "react-dom/client";
import { MarkdownText } from "../components/MarkdownText";
import answer from "./answer.md?raw";
import { ProgressSteps } from "../components/ProgressSteps";
import { SettingsView } from "../views/SettingsView";
import { ChatInlineCard, type UiCard } from "../components/ChatCards";

const at = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const CARDS: UiCard[] = [
  { type: "todo", list: "shopping", items: ["Milk", "Eggs", "Mac and cheese"], where: "Google Tasks" },
  { type: "reminder", reminderId: "r1", title: "Call mum", at: at(18), when: "Today, in 8 hours" },
  { type: "email_draft", approvalId: "a1", to: "ife@example.com", subject: "Running late", body: "Hi Ife, I'm stuck in traffic and will be there by 1:30. Sorry! Go ahead and order." },
  { type: "calendar", rangeLabel: "This week", connected: true, events: [
    { id: "1", title: "Design review", start: at(10), timeLabel: "10:00 AM", location: "Studio B", source: "google" },
    { id: "2", title: "Lunch with Ife", start: at(13), timeLabel: "1:00 PM", location: "Terra Kulture", source: "google" },
    { id: "3", title: "Call mum", start: at(18), timeLabel: "6:00 PM", source: "annie" } ] },
  { type: "currency", amount: 100, from: "USD", to: "NGN", converted: 154320, rate: 1543.2, date: "23 Dec", source: "Frankfurter" },
  { type: "watcher", id: "w1", url: "https://jumia.com.ng/ps5", domain: "jumia.com.ng", label: "PS5", lastHash: "x", status: "active", was: "₦612,000", now: "₦589,000", lastCheckedAt: new Date().toISOString() },
  { type: "file", name: "Trip plan.pdf", format: "pdf", url: "https://example.com/f" },
  { type: "search", query: "best suya in Lekki", source: "Web search", results: ["eatdrinklagos.com", "guardian.ng", "tripadvisor.com", "timeout.com", "pulse.ng"].map((d) => ({ title: `Five suya spots worth the queue, says ${d}`, url: `https://${d}/suya`, domain: d, snippet: "Five places worth the queue." })) },
  { type: "emails", label: "Unread", unreadCount: 6, items: ["Your flight to Abuja", "Invoice 204", "Lunch on Friday?", "Your order has shipped", "Minutes from Monday", "Password changed"].map((subject, i) => ({ id: String(i), subject, from: ["Air Peace", "Ada Obi", "Ife", "Jumia", "Tunde Bello", "GitHub"][i], snippet: "", date: "Tue 22 Dec, 9:14 AM" })) },
  { type: "email_detail", subject: "Your flight to Abuja", from: "Air Peace", date: "Tue 22 Dec, 9:14 AM", excerpt: "Your flight to Abuja leaves at 7:10 AM from the domestic terminal.\nBoarding is at 6:30 AM. Bring the card you paid with.\nBags close 45 minutes before.\nThank you for flying with us.", links: ["https://flyairpeace.com/checkin"], searchPrompt: "Search the web for air peace" },
  { type: "automation", id: "a", kind: "cron_routine", title: "Every weekday at 8am send me the news", status: "active", nextRunAt: at(20) },
];

// /cards.html?settings shows Settings, with the server's answers made up.
const settings = new URLSearchParams(location.search).has("settings");
if (settings) {
  const DATA: Record<string, unknown> = {
    "/api/usage": { plan: "base", owner: false, day: { used: 31200, limit: 80000, resetsAt: at(24) }, week: { used: 98000, limit: 400000, resetsAt: at(24) } },
    "/api/about": { state: "Lagos", city: "", cinema: "" },
    "/api/preferences/quiet-hours": { quietEnabled: true, quietStart: 22, quietEnd: 7 },
    "/api/digest/preferences": { preferences: [{ section: "spending", muted: 1, snoozedUntil: null }] },
    "/api/logins": { logins: [{ site: "jumia.com.ng", username: "tola@example.com", savedAt: at(8) }] },
  };
  const real = window.fetch;
  window.fetch = async (url, init) => { const hit = DATA[String(url).split("?")[0]]; return hit ? new Response(JSON.stringify(hit), { headers: { "content-type": "application/json" } }) : real(url, init); };
}
const none = () => {};

// /cards.html?attach shows the attachment drawer over an empty page.
function Attach() {
  const [picks, setPicks] = useState<Pick[]>([]);
  return (
    <div className="fixed inset-x-0 bottom-0 p-4 text-[var(--a-ink)]">
      <Chips picks={picks} note={null} onRemove={(id) => setPicks((p) => p.filter((x) => x.id !== id))} />
      <AttachButton count={picks.length} onFiles={(f) => setPicks((p) => [...p, ...accept(f, p.length).ok])} />
    </div>
  );
}
const attach = new URLSearchParams(location.search).has("attach");

createRoot(document.getElementById("root")!).render(
  attach ? <Attach /> :
  settings ? <SettingsView me={{ authenticated: true, name: "Tola", email: "tola@example.com" } as never} passkeyBusy={false} onSignIn={none} onPasskeySignIn={none} onPasskeyRegister={none} onSignOut={none} onDownload={none} onDelete={none} /> :
  <div style={{ maxWidth: 420, margin: "0 auto", padding: "20px 14px 80px", color: "var(--a-ink)", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
    <ProgressSteps steps={[{ label: "Checking your calendar", state: "done" }, { label: "Finding related emails", state: "doing" }, { label: "Making the document", state: "waiting" }]} />
    <ProgressSteps steps={[{ label: "Searching the web", state: "done" }]} />
    <MarkdownText content={answer} />
    {CARDS.map((c, i) => <ChatInlineCard key={i} card={c} asked="Every weekday at 8am send me the news please" onAskDraft={() => {}} onSendPrompt={() => {}} />)}
  </div>,
);
