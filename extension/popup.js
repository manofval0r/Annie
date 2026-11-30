const API_BASE = "https://anny-bre.pages.dev";

const BLOCKED_SESSION_DOMAINS = [
  "accounts.google.com",
  "google.com",
  "login.microsoftonline.com",
  "login.live.com",
  "okta.com",
  "auth0.com",
  "appleid.apple.com",
  "paypal.com",
  "stripe.com",
];

function isBlockedDomain(rawDomain) {
  const host = String(rawDomain || "").trim().toLowerCase().replace(/^www\./, "");
  if (!host) return true;
  return BLOCKED_SESSION_DOMAINS.some((b) => host === b || host.endsWith("." + b));
}

const pairBadge = document.getElementById("pair-badge");
const unpairedView = document.getElementById("unpaired-view");
const pairedView = document.getElementById("paired-view");
const linkCodeInput = document.getElementById("link-code");
const pairBtn = document.getElementById("pair-btn");
const unpairedStatus = document.getElementById("unpaired-status");
const activeDomainEl = document.getElementById("active-domain");
const syncBtn = document.getElementById("sync-btn");
const forgetBtn = document.getElementById("forget-btn");
const unpairBtn = document.getElementById("unpair-btn");
const pairedStatus = document.getElementById("paired-status");

let currentTabUrl = "";
let currentDomain = "";
let extToken = "";

async function loadActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.startsWith("https://")) {
    activeDomainEl.textContent = "Open an HTTPS site";
    syncBtn.disabled = true;
    forgetBtn.disabled = true;
    return;
  }
  const u = new URL(tab.url);
  currentTabUrl = tab.url;
  currentDomain = u.hostname.toLowerCase().replace(/^www\./, "");
  activeDomainEl.textContent = currentDomain;

  if (isBlockedDomain(currentDomain)) {
    syncBtn.disabled = true;
    forgetBtn.disabled = true;
    pairedStatus.textContent = "Blocked: master identity providers and payment portals cannot be synced.";
  } else {
    syncBtn.disabled = false;
    forgetBtn.disabled = false;
    syncBtn.textContent = `Sync ${currentDomain} to Annie`;
    forgetBtn.textContent = `Forget ${currentDomain}`;
  }
}

function renderState(token) {
  extToken = token || "";
  if (extToken) {
    pairBadge.textContent = "Paired";
    unpairedView.classList.add("hidden");
    pairedView.classList.remove("hidden");
    void loadActiveTab();
  } else {
    pairBadge.textContent = "Unpaired";
    pairedView.classList.add("hidden");
    unpairedView.classList.remove("hidden");
  }
}

pairBtn.addEventListener("click", async () => {
  const code = linkCodeInput.value.trim().toUpperCase();
  if (!/^LINK-\d{6}$/.test(code)) {
    unpairedStatus.textContent = "Enter a valid LINK-XXXXXX code.";
    return;
  }
  pairBtn.disabled = true;
  unpairedStatus.textContent = "Pairing...";
  try {
    const res = await fetch(`${API_BASE}/api/extension/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkCode: code }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.token) {
      unpairedStatus.textContent = data.error || "Pairing failed.";
      return;
    }
    await chrome.storage.local.set({ annieExtToken: data.token });
    linkCodeInput.value = "";
    unpairedStatus.textContent = "";
    renderState(data.token);
  } catch {
    unpairedStatus.textContent = "Network error reaching Annie.";
  } finally {
    pairBtn.disabled = false;
  }
});

syncBtn.addEventListener("click", async () => {
  if (!currentTabUrl || !currentDomain || isBlockedDomain(currentDomain)) return;
  syncBtn.disabled = true;
  pairedStatus.textContent = `Encrypting ${currentDomain} session...`;
  try {
    const rawCookies = await chrome.cookies.getAll({ url: currentTabUrl });
    const cookies = rawCookies.slice(0, 40).map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path || "/",
    }));
    if (cookies.length === 0) {
      pairedStatus.textContent = `No active cookies found for ${currentDomain}. Sign in first.`;
      return;
    }
    const res = await fetch(`${API_BASE}/api/browser-session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${extToken}`,
      },
      body: JSON.stringify({ domain: currentDomain, cookieInput: JSON.stringify(cookies) }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      pairedStatus.textContent = data.error || "Sync failed.";
      return;
    }
    pairedStatus.textContent = `Synced ${data.cookieCount} encrypted cookies for ${currentDomain} — ready on Web, Telegram & Discord!`;
  } catch {
    pairedStatus.textContent = "Failed to sync session.";
  } finally {
    syncBtn.disabled = false;
  }
});

forgetBtn.addEventListener("click", async () => {
  if (!currentDomain) return;
  forgetBtn.disabled = true;
  pairedStatus.textContent = `Removing ${currentDomain} session...`;
  try {
    const res = await fetch(`${API_BASE}/api/browser-session/${encodeURIComponent(currentDomain)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${extToken}` },
    });
    pairedStatus.textContent = res.ok ? `Removed saved session for ${currentDomain}.` : "Could not remove session.";
  } catch {
    pairedStatus.textContent = "Network error removing session.";
  } finally {
    forgetBtn.disabled = false;
  }
});

unpairBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove("annieExtToken");
  pairedStatus.textContent = "";
  renderState("");
});

chrome.storage.local.get(["annieExtToken"], (res) => {
  renderState(res?.annieExtToken || "");
});
