// Dev only (/cards.html): every chat card with sample data, to check them against the mockup.
import "@fontsource-variable/nunito";
import "../index.css";
import { createRoot } from "react-dom/client";
import { MarkdownText } from "../components/MarkdownText";
import answer from "./answer.md?raw";
import { ChatInlineCard, type UiCard } from "../components/ChatCards";

const at = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const CARDS: UiCard[] = [
  { type: "reminder", reminderId: "r1", title: "Call mum", at: at(18), when: "Today, in 8 hours" },
  { type: "email_draft", approvalId: "a1", to: "ife@example.com", subject: "Running late", body: "Hi Ife, I'm stuck in traffic and will be there by 1:30. Sorry! Go ahead and order." },
  { type: "calendar", rangeLabel: "This week", connected: true, events: [
    { id: "1", title: "Design review", start: at(10), timeLabel: "10:00 AM", location: "Studio B", source: "google" },
    { id: "2", title: "Lunch with Ife", start: at(13), timeLabel: "1:00 PM", location: "Terra Kulture", source: "google" },
    { id: "3", title: "Call mum", start: at(18), timeLabel: "6:00 PM", source: "annie" } ] },
  { type: "currency", amount: 100, from: "USD", to: "NGN", converted: 154320, rate: 1543.2, date: "23 Dec", source: "Frankfurter" },
  { type: "watcher", id: "w1", url: "https://jumia.com.ng/ps5", domain: "jumia.com.ng", label: "PS5", lastHash: "x", status: "active", was: "₦612,000", now: "₦589,000", lastCheckedAt: new Date().toISOString() },
  { type: "file", name: "Trip plan.pdf", format: "pdf", url: "https://example.com/f" },
  { type: "search", query: "best suya in Lekki", source: "Web search", results: [{ title: "Suya spots", url: "https://example.com", domain: "example.com", snippet: "Five places worth the queue." }] },
  { type: "email_detail", subject: "Your flight", from: "Air Peace", date: "Mon", excerpt: "Your flight to Abuja leaves at 7:10 AM." },
];

createRoot(document.getElementById("root")!).render(
  <div style={{ maxWidth: 420, margin: "0 auto", padding: "20px 14px 80px", color: "#F4F6F8", display: "grid", gap: 8 }}>
    <MarkdownText content={answer} />
    {CARDS.map((c, i) => <ChatInlineCard key={i} card={c} onAskDraft={() => {}} onSendPrompt={() => {}} />)}
  </div>,
);
