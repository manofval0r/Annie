import { Fragment, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

function isSafeHref(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:";
  } catch {
    return false;
  }
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Matches: [label](url), `code`, **bold**, *italic*, or bare https:// URL
  const tokenRe = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|(https?:\/\/[^\s<>()]+))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;

  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(<Fragment key={key++}>{text.slice(last, m.index)}</Fragment>);
    }
    if (m[2] && m[3] && isSafeHref(m[3])) {
      nodes.push(
        <a
          key={key++}
          href={m[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#F4F6F8] underline decoration-[#A8B0B8]/60 underline-offset-2 transition hover:decoration-[#F4F6F8]"
        >
          {m[2]}
        </a>
      );
    } else if (m[4]) {
      nodes.push(
        <code
          key={key++}
          className="rounded-md border border-[#A8B0B8]/20 bg-[#0D0E11] px-1.5 py-0.5 font-mono text-[13px] text-[#F4F6F8]"
        >
          {m[4]}
        </code>
      );
    } else if (m[5]) {
      nodes.push(
        <strong key={key++} className="font-extrabold text-[#F4F6F8]">
          {m[5]}
        </strong>
      );
    } else if (m[6]) {
      nodes.push(
        <em key={key++} className="italic text-[#D6DCE2]">
          {m[6]}
        </em>
      );
    } else if (m[7] && isSafeHref(m[7])) {
      const cleanUrl = m[7].replace(/[.,;!?]+$/, "");
      const trailing = m[7].slice(cleanUrl.length);
      nodes.push(
        <Fragment key={key++}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-semibold text-[#F4F6F8] underline decoration-[#A8B0B8]/60 underline-offset-2 transition hover:decoration-[#F4F6F8]"
          >
            {cleanUrl}
          </a>
          {trailing}
        </Fragment>
      );
    } else {
      nodes.push(<Fragment key={key++}>{m[0]}</Fragment>);
    }
    last = m.index + m[0].length;
  }

  if (last < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(last)}</Fragment>);
  }
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11]">
      <div className="flex items-center justify-between border-b border-[#A8B0B8]/15 px-3 py-1.5 text-[11.5px] font-bold text-[#A8B0B8]">
        <span>{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[#D6DCE2] transition hover:text-[#F4F6F8]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-[#D6DCE2]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownText({ content }: { content: string }) {
  // Split into fenced code blocks and text blocks
  const segments = content.split(/```(\w*)\n([\s\S]*?)```/g);
  const blocks: ReactNode[] = [];
  let key = 0;

  for (let i = 0; i < segments.length; i += 3) {
    const prose = segments[i];
    if (prose) {
      const lines = prose.split("\n");
      let idx = 0;
      while (idx < lines.length) {
        const line = lines[idx];
        const trimmed = line.trim();
        if (!trimmed) {
          idx++;
          continue;
        }
        // Headings
        const hMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
        if (hMatch) {
          blocks.push(
            <div key={key++} className="mt-2 mb-1 text-[15.5px] font-extrabold text-[#F4F6F8]">
              {renderInline(hMatch[2])}
            </div>
          );
          idx++;
          continue;
        }
        // Unordered list
        if (/^[-*•]\s+/.test(trimmed)) {
          const items: string[] = [];
          while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
            items.push(lines[idx].trim().replace(/^[-*•]\s+/, ""));
            idx++;
          }
          blocks.push(
            <ul key={key++} className="my-1.5 space-y-1.5 pl-4">
              {items.map((it, li) => (
                <li key={li} className="list-disc text-[#D6DCE2] marker:text-[#A8B0B8]">
                  {renderInline(it)}
                </li>
              ))}
            </ul>
          );
          continue;
        }
        // Ordered list
        if (/^\d+\.\s+/.test(trimmed)) {
          const items: string[] = [];
          while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
            items.push(lines[idx].trim().replace(/^\d+\.\s+/, ""));
            idx++;
          }
          blocks.push(
            <ol key={key++} className="my-1.5 space-y-1.5 pl-5">
              {items.map((it, li) => (
                <li key={li} className="list-decimal text-[#D6DCE2] marker:text-[#A8B0B8]">
                  {renderInline(it)}
                </li>
              ))}
            </ol>
          );
          continue;
        }
        // Normal paragraph
        blocks.push(
          <p key={key++} className="my-1 leading-relaxed text-[#F4F6F8] first:mt-0 last:mb-0">
            {renderInline(trimmed)}
          </p>
        );
        idx++;
      }
    }
    if (i + 2 < segments.length) {
      blocks.push(<CodeBlock key={key++} lang={segments[i + 1]} code={segments[i + 2].replace(/\n$/, "")} />);
    }
  }

  return <div className="space-y-1 text-[15px]">{blocks}</div>;
}
