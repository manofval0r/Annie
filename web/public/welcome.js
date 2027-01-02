// The tappable example, the billing switch and the fade-in. Without this file the page still reads fine.
const chat = document.getElementById("chat"), choices = document.getElementById("choices"), tag = document.getElementById("tag");
const card = (label, big, rest) => `<div class="card"><small>${label}</small><strong>${big}</strong>${rest}</div>`;
// Each demo is a list of turns: what appears, then the buttons that lead to the next turn.
const demos = {
  invoice: [
    ["<p class='me'>Acme owes me $450. It was due Friday.</p>" + card("Invoice · 3 days late", "$450 · Acme Studio", "<p class='draft'>Hi Sam, a quick note that invoice 014 for $450 was due on Friday. Could you tell me when to expect it?</p>"), ["Approve and send", "Make it friendlier"]],
    ["<p class='her'>Sent from your email. I'll check with you on Thursday.</p>" + card("Thursday 10:00", "Any reply from Acme?", "<p>Still unpaid? I'll have a second note ready.</p>"), ["They paid", "Not yet"]],
    ["<p class='her'>Marked as paid. Nice work getting that in.</p>", ["Start again"]],
  ],
  remind: [
    ["<p class='me'>Remind me to call Tunde tomorrow at 10</p>" + card("Reminder", "Tomorrow, 10:00", "<p>Call Tunde</p>"), ["Looks good", "Make it 11"]],
    ["<p class='her'>Set. I'll nudge you then.</p>", ["Start again"]],
  ],
  money: [
    ["<p class='me'>I spent ₦5,000 on data</p>" + card("Noted", "₦5,000 · Data", "<p>₦42,500 spent this month.</p>"), ["Where did it go?"]],
    [card("This month", "₦42,500", "<div class='bar'><i style='flex:5'></i><i style='flex:3'></i><i style='flex:2'></i></div><p>Data ₦21,000 · Transport ₦13,000 · Food ₦8,500</p>"), ["Start again"]],
  ],
};
let name = "invoice", at = 0;
// The other buttons show a second answer for the same step.
const other = {
  "Make it friendlier": "<p class='draft her'>Hi Sam! Hope your week's going well. Invoice 014 ($450) was due Friday. When should I look out for it?</p>",
  "Make it 11": "<p class='her'>Moved to 11:00.</p>",
  "Not yet": "<p class='her'>Here's the second note, ready for you to approve. I won't send it until you do.</p>",
};
function show(html) { chat.insertAdjacentHTML("beforeend", html); chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" }); }
function turn() {
  const [html, buttons] = demos[name][at];
  show(html);
  choices.replaceChildren(...buttons.map((label, i) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => {
      if (label === "Start again") return start(name);
      if (i > 0 && other[label]) { show(other[label]); b.remove(); return; }
      at += 1;
      turn();
    };
    return b;
  }));
}
function start(next) {
  name = next; at = 0; chat.replaceChildren();
  const live = name !== "invoice";
  tag.textContent = live ? "Works today" : "Preview: invoice follow-up is coming soon";
  tag.classList.toggle("live", live);
  turn();
}
const press = (button) => { for (const b of button.parentElement.children) b.setAttribute("aria-pressed", String(b === button)); };
for (const b of document.querySelectorAll("[data-demo]")) b.onclick = () => { press(b); start(b.dataset.demo); };
for (const b of document.querySelectorAll("[data-period]")) b.onclick = () => {
  press(b);
  const p = b.dataset.period;
  for (const el of document.querySelectorAll(".price[data-week]")) el.textContent = el.dataset[p];
  for (const el of document.querySelectorAll(".per")) el.textContent = "a " + p;
};
start("invoice");
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
  }, { threshold: 0.12 });
  for (const el of document.querySelectorAll(".reveal")) { el.classList.add("wait"); seen.observe(el); }
}
