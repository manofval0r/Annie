/**
 * Dark or light, as the person chose. "system" follows the phone or computer. The default is dark, which is
 * how Annie has always looked. The same few lines run in index.html before the page paints, so there is no flash.
 */
export type Look = "dark" | "light" | "system";
const KEY = "annie-look";

export function getLook(): Look {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "system" ? v : "dark";
  } catch {
    return "dark";
  }
}

const dark = window.matchMedia?.("(prefers-color-scheme: dark)");

export function applyLook(look: Look = getLook()) {
  const light = look === "light" || (look === "system" && dark?.matches === false);
  document.documentElement.dataset.theme = light ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#ffffff" : "#0d0e11");
}

export function setLook(look: Look) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* private mode: it still changes for this visit */
  }
  applyLook(look);
}

// "System" must follow the phone when it changes at sunset.
dark?.addEventListener?.("change", () => {
  if (getLook() === "system") applyLook("system");
});
