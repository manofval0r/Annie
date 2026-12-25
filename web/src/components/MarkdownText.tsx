import { isItem, parseList, type MdList } from "./mdList";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import katex from "katex";
import { Check, Code2, Copy, WrapText } from "lucide-react";

function isSafeHref(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:";
  } catch {
    return false;
  }
}

function renderLatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return "";
  }
}

function isLikelyMathExpr(expr: string): boolean {
  const s = expr.trim();
  if (!s || s.length > 280) return false;
  // Guard currency prices like "$11.99/mo" or "$50 to $100"
  if (/^\d[\d,.]*(?:\s*(?:\/mo|\/yr|k|m|b|usd|eur|gbp|ngn))?$/i.test(s)) return false;
  return /[\\^_=+\-*/<>()[\]{}]|^[a-zA-Z]$/.test(s);
}

const LANG_LABELS: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TSX",
  typescript: "TypeScript",
  js: "JavaScript",
  jsx: "JSX",
  javascript: "JavaScript",
  py: "Python",
  python: "Python",
  sh: "Bash",
  bash: "Bash",
  zsh: "Shell",
  ps1: "PowerShell",
  powershell: "PowerShell",
  sql: "SQL",
  json: "JSON",
  css: "CSS",
  html: "HTML",
  md: "Markdown",
  yaml: "YAML",
  yml: "YAML",
  go: "Go",
  rust: "Rust",
  rs: "Rust",
};

const KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "async", "await", "import", "export", "from", "default",
  "if", "else", "for", "while", "switch", "case", "break", "continue", "try", "catch", "finally", "throw",
  "new", "class", "extends", "implements", "interface", "type", "enum", "public", "private", "readonly",
  "true", "false", "null", "undefined", "void", "typeof", "in", "of", "as",
  "def", "lambda", "with", "yield", "pass", "None", "True", "False", "and", "or", "not", "elif", "raise",
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE",
  "ALTER", "ADD", "COLUMN", "INDEX", "ON", "JOIN", "LEFT", "ORDER", "BY", "LIMIT", "AND", "OR", "NOT", "NULL",
]);

function highlightCode(code: string, lang: string): ReactNode[] {
  const isJson = lang.toLowerCase() === "json";
  const tokenRe =
    /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = tokenRe.exec(code)) !== null) {
    if (m.index > last) out.push(<Fragment key={k++}>{code.slice(last, m.index)}</Fragment>);
    const tok = m[0];
    if (tok.startsWith("//") || tok.startsWith("/*") || (tok.startsWith("#") && !isJson)) {
      out.push(<span key={k++} className="tok-cmt">{tok}</span>);
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
      const after = code.slice(m.index + tok.length).trimStart();
      const cls = isJson && after.startsWith(":") ? "tok-key" : "tok-str";
      out.push(<span key={k++} className={cls}>{tok}</span>);
    } else if (/^\d/.test(tok)) {
      out.push(<span key={k++} className="tok-num">{tok}</span>);
    } else if (KEYWORDS.has(tok) || KEYWORDS.has(tok.toUpperCase())) {
      out.push(<span key={k++} className="tok-kw">{tok}</span>);
    } else if (code[m.index + tok.length] === "(") {
      out.push(<span key={k++} className="tok-fn">{tok}</span>);
    } else {
      out.push(<Fragment key={k++}>{tok}</Fragment>);
    }
    last = m.index + tok.length;
  }
  if (last < code.length) out.push(<Fragment key={k++}>{code.slice(last)}</Fragment>);
  return out;
}

function MathBlock({ expr }: { expr: string }) {
  const [copied, setCopied] = useState(false);
  const html = useMemo(() => renderLatexHtml(expr, true), [expr]);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(expr.trim());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="annie-math-block group relative my-3 overflow-hidden rounded-2xl border border-[var(--a-mute)]/16 bg-[var(--a-bar)] px-4 py-3.5">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy LaTeX formula"
        className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-card)] px-2 py-1 text-[11px] font-semibold text-[var(--a-ink)] opacity-0 transition hover:border-[var(--a-ink)]/40 hover:text-[var(--a-ink)] focus:opacity-100 group-hover:opacity-100"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        <span>{copied ? "Copied" : "LaTeX"}</span>
      </button>
      {html ? (
        <div className="annie-scroll overflow-x-auto text-center" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <code className="block overflow-x-auto text-center font-mono text-[13px] text-[var(--a-ink)]">{expr}</code>
      )}
    </div>
  );
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Matches: [label](url), `code`, \(math\), $math$, **bold**, ~~strike~~, *italic*, or bare https:// URL
  const tokenRe =
    /(\[((?:[^\[\]]|\[[^\]]*\])+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+|mailto:[^\s)]+)\)|`([^`]+)`|\\\((.+?)\\\)|(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)|\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)|(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)|~~([^~]+)~~|(?<![\w*])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?![\w*])|(?<!\w)_(?=[^\s_])([^_]+?)(?<=\S)_(?!\w)|(https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))+))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;

  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(<Fragment key={key++}>{text.slice(last, m.index).replace(/\\\$/g, "$")}</Fragment>);
    }
    if (m[2] && m[3] && isSafeHref(m[3])) {
      nodes.push(
        <a
          key={key++}
          href={m[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[var(--a-ink)] underline decoration-[var(--a-mute)]/60 underline-offset-2 transition hover:decoration-[var(--a-ink)]"
        >
          {m[2].includes("://") ? m[2] : renderInline(m[2])}
        </a>
      );
    } else if (m[4]) {
      nodes.push(
        <code
          key={key++}
          className="rounded-md border border-[var(--a-mute)]/20 bg-[var(--a-bar)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--a-ink)]"
        >
          {m[4]}
        </code>
      );
    } else if (m[5] || (m[6] && isLikelyMathExpr(m[6]))) {
      const expr = m[5] || m[6];
      const html = renderLatexHtml(expr, false);
      nodes.push(
        html ? (
          <span key={key++} className="annie-math-inline" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <Fragment key={key++}>{m[0]}</Fragment>
        )
      );
    } else if (m[7] || m[8]) {
      nodes.push(
        <strong key={key++} className="font-extrabold text-[var(--a-ink)]">
          {renderInline(m[7] || m[8])}
        </strong>
      );
    } else if (m[9]) {
      nodes.push(
        <del key={key++} className="text-[var(--a-mute)] line-through">
          {renderInline(m[9])}
        </del>
      );
    } else if (m[10] || m[11]) {
      nodes.push(
        <em key={key++} className="italic text-[var(--a-ink)]">
          {renderInline(m[10] || m[11])}
        </em>
      );
    } else if (m[12] && isSafeHref(m[12])) {
      const cleanUrl = m[12].replace(/[.,;!?]+$/, "");
      const trailing = m[12].slice(cleanUrl.length);
      nodes.push(
        <Fragment key={key++}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-semibold text-[var(--a-ink)] underline decoration-[var(--a-mute)]/60 underline-offset-2 transition hover:decoration-[var(--a-ink)]"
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
    nodes.push(<Fragment key={key++}>{text.slice(last).replace(/\\\$/g, "$")}</Fragment>);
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
  const [wrap, setWrap] = useState(false);
  const label = LANG_LABELS[lang.toLowerCase()] || (lang ? lang.toUpperCase() : "Code");
  const highlighted = useMemo(() => highlightCode(code, lang), [code, lang]);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-bar)] shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--a-mute)]/12 bg-[var(--a-card)] px-3.5 py-2 text-[12px] font-semibold text-[var(--a-mute)]">
        <div className="flex items-center gap-2">
          <Code2 className="h-3.5 w-3.5 text-[#8AB4F8]" />
          <span className="text-[var(--a-ink)]">{label}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            aria-pressed={wrap}
            title={wrap ? "Disable line wrap" : "Wrap long lines"}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] transition active:scale-95 ${
              wrap ? "bg-[var(--a-inv)]/14 text-[var(--a-ink)]" : "text-[var(--a-mute)] hover:bg-[var(--a-inv)]/8 hover:text-[var(--a-ink)]"
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Wrap</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-[var(--a-ink)] transition hover:bg-[var(--a-inv)]/10 hover:text-[var(--a-ink)] active:scale-95"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#81C995]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy code"}</span>
          </button>
        </div>
      </div>
      <pre
        className={`annie-scroll overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-[1.65] text-[var(--a-ink)] ${
          wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
        }`}
      >
        <code>{highlighted}</code>
      </pre>
    </div>
  );
}

/** One list and what is nested in it. Numbers are the ones she wrote, so a list cut in two still counts on. */
function ListView({ list, deep = false }: { list: MdList; deep?: boolean }) {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag className={`${deep ? "mt-1 space-y-1" : "my-2 space-y-2"} ${list.ordered ? "list-decimal pl-6" : deep ? "list-[circle] pl-5" : "list-disc pl-5"}`}>
      {list.items.map((it, i) => (
        <li key={i} {...(list.ordered ? { value: it.value } : {})} className="pl-0.5 leading-relaxed text-[var(--a-ink)] marker:font-bold marker:text-[var(--a-mute)]">
          {it.lines.map((l, n) => (n === 0 ? <Fragment key={n}>{renderInline(l)}</Fragment> : <p key={n} className="mt-0.5">{renderInline(l)}</p>))}
          {it.children.map((c, n) => <ListView key={n} list={c} deep />)}
        </li>
      ))}
    </Tag>
  );
}

/** While an answer is still arriving, a code block has no end yet: draw it as code, not as its marks. */
const closeFence = (text: string) => ((text.match(/^\s*```/gm)?.length ?? 0) % 2 ? `${text}\n\`\`\`` : text);

export function MarkdownText({ content }: { content: string }) {
  // Split into fenced code blocks and prose blocks
  const segments = closeFence(content).split(/```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g);
  const blocks: ReactNode[] = [];
  let key = 0;

  for (let i = 0; i < segments.length; i += 3) {
    const prose = segments[i];
    if (prose) {
      // Split display math blocks ($$...$$ or \[...\]) before line-level markdown parsing
      const mathParts = prose.split(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])/g);
      for (const part of mathParts) {
        if (!part) continue;
        if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
          blocks.push(<MathBlock key={key++} expr={part.slice(2, -2)} />);
          continue;
        }
        if (part.startsWith("\\[") && part.endsWith("\\]") && part.length > 4) {
          blocks.push(<MathBlock key={key++} expr={part.slice(2, -2)} />);
          continue;
        }

        const lines = part.split("\n");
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
            blocks.push(<hr key={key++} className="my-2.5 border-t border-[var(--a-mute)]/20" />);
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
              <div key={key++} className="annie-scroll my-2.5 overflow-x-auto rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)]/80">
                <table className="w-full border-collapse text-left text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[var(--a-mute)]/20 bg-[var(--a-card)]">
                      {headers.map((h, hi) => (
                        <th key={hi} className="whitespace-nowrap px-3 py-2 font-extrabold text-[var(--a-ink)]">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--a-mute)]/12">
                    {rows.map((row, ri) => (
                      <tr key={ri} className="align-top transition-colors hover:bg-[var(--a-card)]/50">
                        {headers.map((_, ci) => (
                          <td key={ci} className="px-3 py-2 leading-relaxed text-[var(--a-ink)]">
                            {(row[ci] ?? "").split(/<br\s*\/?>/i).map((t, bi) => <Fragment key={bi}>{bi > 0 && <br />}{renderInline(t)}</Fragment>)}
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
                className="my-2 border-l-2 border-[var(--a-mute)]/40 pl-3 text-[14px] italic text-[var(--a-ink)]"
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
          const hMatch = trimmed.match(/^(#{1,6})\s+(.+)/);
          if (hMatch) {
            const level = hMatch[1].length;
            const sizeClass = level === 1 ? "text-[20px]" : level === 2 ? "text-[18px]" : "text-[16px]";
            blocks.push(
              <div key={key++} className={`mb-1 mt-3.5 font-extrabold leading-snug first:mt-0 text-[var(--a-ink)] ${sizeClass}`}>
                {renderInline(hMatch[2])}
              </div>
            );
            idx++;
            continue;
          }
          if (isItem(line)) {
            const { list, next } = parseList(lines, idx);
            blocks.push(...list.map((l) => <ListView key={key++} list={l} />));
            idx = next;
            continue;
          }
          // Normal paragraph
          blocks.push(
            <p key={key++} className="my-1 leading-relaxed text-[var(--a-ink)] first:mt-0 last:mb-0">
              {renderInline(trimmed)}
            </p>
          );
          idx++;
        }
      }
    }
    if (i + 2 < segments.length) {
      blocks.push(<CodeBlock key={key++} lang={segments[i + 1]} code={segments[i + 2].replace(/\n$/, "")} />);
    }
  }

  return <div className="space-y-1 text-[15px]">{blocks}</div>;
}
