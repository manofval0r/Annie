import { useEffect, useState, type ReactNode } from "react";

/** Draws an answer as a picture and shares it, or downloads it where there is no share sheet. */
async function sharePicture(text: string) {
  const W = 1080, pad = 80, step = 56;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = '600 38px Nunito Variable, Nunito, sans-serif';
  g.font = font;
  const lines: string[] = [];
  for (const para of text.replace(/[*_`#]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > W - pad * 2) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  const shown = lines.slice(0, 30);
  canvas.width = W;
  canvas.height = shown.length * step + pad * 2 + 90;
  g.fillStyle = "#14161B";
  g.fillRect(0, 0, W, canvas.height);
  g.fillStyle = "#F4F6F8";
  g.font = font;
  shown.forEach((l, i) => g.fillText(l, pad, pad + 40 + i * step));
  g.fillStyle = "#FFC24D";
  g.font = '900 34px Nunito Variable, Nunito, sans-serif';
  g.fillText("Annie", pad, canvas.height - pad / 2 - 10);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const file = new File([blob], "annie.png", { type: "image/png" });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {});
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  }
}

/** Tap a line of an answer to act on it. */
export function AnswerActions({ answer, onSend, children }: { answer: string; onSend: (text: string) => void; children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; line: string } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  const item = "block min-h-[44px] w-full rounded-full px-4 text-left text-[14px] font-extrabold hover:bg-[var(--a-ink)]/10";
  return (
    <div
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("a,button,input,pre,code,table") || window.getSelection()?.toString()) return;
        const line = target.closest("li,p,h1,h2,h3,h4")?.textContent?.trim();
        if (!line) return;
        e.stopPropagation();
        setMenu({ x: Math.min(e.clientX, window.innerWidth - 200), y: Math.min(e.clientY, window.innerHeight - 170), line: line.slice(0, 200) });
      }}
    >
      {children}
      {menu && (
        <div role="menu" className="fixed z-50 w-[184px] rounded-[var(--a-r-card)] border border-[var(--a-edge)] bg-[var(--a-card)] p-1.5 text-[var(--a-ink)] shadow-xl" style={{ left: menu.x, top: menu.y }}>
          <button type="button" role="menuitem" className={item} onClick={() => onSend(`Remind me about ${menu.line}`)}>Remind me</button>
          <button type="button" role="menuitem" className={item} onClick={() => onSend(`Book ${menu.line}`)}>Book</button>
          <button type="button" role="menuitem" className={item} onClick={() => void sharePicture(answer)}>Share as picture</button>
        </div>
      )}
    </div>
  );
}
