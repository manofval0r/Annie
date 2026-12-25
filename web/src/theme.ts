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
  reveal(() => applyLook(look));
}

// Where the person last pressed: the new theme grows out of there.
const touch = { x: 0, y: 0 };
window.addEventListener?.("pointerdown", (e) => Object.assign(touch, { x: e.clientX, y: e.clientY }), { capture: true, passive: true });

/** The new theme spreads as a circle from the sun or moon that was pressed. Instant where motion is off or unsupported. */
function reveal(change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return change();
  const { x, y } = touch;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc
    .startViewTransition(change)
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
}

// "System" must follow the phone when it changes at sunset.
dark?.addEventListener?.("change", () => {
  if (getLook() === "system") applyLook("system");
});
