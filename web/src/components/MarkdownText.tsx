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
  // Matches: [label](url), `code`, **bold**, ~~strike~~, *italic*, or bare https:// URL
  const tokenRe = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*|(https?:\/\/[^\s<>()]+))/g;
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
        <del key={key++} className="text-[#A8B0B8] line-through">
          {m[6]}
        </del>
      );
    } else if (m[7]) {
      nodes.push(
        <em key={key++} className="italic text-[#D6DCE2]">
          {m[7]}
        </em>
      );
    } else if (m[8] && isSafeHref(m[8])) {
      const cleanUrl = m[8].replace(/[.,;!?]+$/, "");
      const trailing = m[8].slice(cleanUrl.length);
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

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = parseTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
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
        // Horizontal rule
        if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
          blocks.push(<hr key={key++} className="my-2.5 border-t border-[#A8B0B8]/20" />);
          idx++;
          continue;
        }
        // GFM Table
        if (trimmed.includes("|") && idx + 1 < lines.length && isTableSeparator(lines[idx + 1])) {
          const headers = parseTableRow(trimmed);
          idx += 2;
          const rows: string[][] = [];
          while (idx < lines.length && lines[idx].trim().includes("|") && !/^[-*•]\s+/.test(lines[idx].trim())) {
            rows.push(parseTableRow(lines[idx]));
            idx++;
          }
          blocks.push(
            <div key={key++} className="annie-scroll my-2.5 overflow-x-auto rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11]/80">
              <table className="w-full border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#A8B0B8]/20 bg-[#1A1C20]">
                    {headers.map((h, hi) => (
                      <th key={hi} className="px-3 py-2 font-extrabold text-[#F4F6F8] whitespace-nowrap">
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#A8B0B8]/12">
                  {rows.map((row, ri) => (
                    <tr key={ri} className="align-top transition-colors hover:bg-[#1A1C20]/50">
                      {headers.map((_, ci) => (
                        <td key={ci} className="px-3 py-2 leading-relaxed text-[#D6DCE2]">
                          {renderInline(row[ci] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          continue;
        }
        // Blockquote
        if (/^>\s?/.test(trimmed)) {
          const qLines: string[] = [];
          while (idx < lines.length && /^>\s?/.test(lines[idx].trim())) {
            qLines.push(lines[idx].trim().replace(/^>\s?/, ""));
            idx++;
          }
          blocks.push(
            <blockquote
              key={key++}
              className="my-2 border-l-2 border-[#A8B0B8]/40 pl-3 text-[14px] italic text-[#D6DCE2]"
            >
              {qLines.map((ql, qi) => (
                <p key={qi} className="my-0.5">
                  {renderInline(ql)}
                </p>
              ))}
            </blockquote>
          );
          continue;
        }
        // Headings
        const hMatch = trimmed.match(/^(#{1,4})\s+(.+)/);
        if (hMatch) {
          const level = hMatch[1].length;
          const sizeClass = level === 1 ? "text-[17px]" : level === 2 ? "text-[16px]" : "text-[15px]";
          blocks.push(
            <div key={key++} className={`mt-2.5 mb-1 font-extrabold text-[#F4F6F8] ${sizeClass}`}>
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
