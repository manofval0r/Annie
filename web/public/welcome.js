// Sections fade in as they arrive, and Annie runs across the page as you scroll.
// Without this file, or with reduced motion, everything is simply visible.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
  }, { threshold: 0.15 });
  for (const el of document.querySelectorAll(".reveal")) { el.classList.add("wait"); seen.observe(el); }
  const track = document.querySelector(".walk"), cat = track.firstElementChild;
  const move = () => {
    const box = track.getBoundingClientRect();
    const done = Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight * 0.8)));
    const x = done * (box.width - 168);
    cat.style.transform = "translateX(" + x + "px)";
    cat.style.backgroundPositionX = -168 * (Math.floor(x / 14) % 12) + "px";
  };
  addEventListener("scroll", move, { passive: true });
  addEventListener("resize", move);
  move();
}
