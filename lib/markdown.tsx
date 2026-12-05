// Terminal-flavored markdown renderer: turns the post corpus into React nodes
// styled like a real text-mode document (underlined headers, boxed code, etc).
import React from "react";

type Inline = React.ReactNode;

/** Inline markdown: **bold**, *italic*, `code`, [text](url) */
function renderInline(text: string): Inline[] {
  const out: Inline[] = [];
  // tokenizer: bold | italic | code | link
  const re = /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      out.push(<strong key={k++} className="md-strong">{m[2]}</strong>);
    } else if (m[3]) {
      out.push(<em key={k++} className="md-em">{m[4]}</em>);
    } else if (m[5]) {
      out.push(<code key={k++} className="md-code">{m[6]}</code>);
    } else if (m[7]) {
      out.push(
        <a key={k++} className="md-link" href={m[9]} target="_blank" rel="noopener noreferrer">
          {m[8]}
        </a>
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

interface Block {
  type: "h1" | "h2" | "h3" | "p" | "ul" | "ol" | "code" | "quote" | "hr";
  lines?: string[];
  lang?: string;
  items?: { marker: string; text: string }[];
  start?: number;
}

function parseBlocks(md: string): Block[] {
  const lines = md.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const H1_RE = /^# (.+)$/;
  const H2_RE = /^## (.+)$/;
  const H3_RE = /^### (.+)$/;
  const UL_RE = /^[-*] (.+)$/;
  const OL_RE = /^(\d+)\. (.+)$/;
  const QUOTE_RE = /^> ?(.*)$/;
  const HR_RE = /^---+$/;
  const FENCE_RE = /^```(\w*)$/;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") { i++; continue; }

    let m: RegExpMatchArray | null;
    if ((m = line.match(FENCE_RE))) {
      const lang = m[1] || "text";
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++; // skip closing fence
      blocks.push({ type: "code", lines: buf, lang });
      continue;
    }
    if ((m = line.match(H1_RE))) { blocks.push({ type: "h1", lines: [m[1]] }); i++; continue; }
    if ((m = line.match(H2_RE))) { blocks.push({ type: "h2", lines: [m[1]] }); i++; continue; }
    if ((m = line.match(H3_RE))) { blocks.push({ type: "h3", lines: [m[1]] }); i++; continue; }
    if (HR_RE.test(line)) { blocks.push({ type: "hr" }); i++; continue; }
    if ((m = line.match(QUOTE_RE))) {
      const buf: string[] = [m[1]];
      i++;
      while (i < lines.length && (m = lines[i].match(QUOTE_RE))) { buf.push(m[1]); i++; }
      blocks.push({ type: "quote", lines: buf });
      continue;
    }
    if ((m = line.match(UL_RE))) {
      const items: { marker: string; text: string }[] = [];
      while (i < lines.length && (m = lines[i].match(UL_RE))) {
        items.push({ marker: "-", text: m[1] });
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if ((m = line.match(OL_RE))) {
      const items: { marker: string; text: string }[] = [];
      const start = parseInt(m[1], 10);
      while (i < lines.length && (m = lines[i].match(OL_RE))) {
        items.push({ marker: m[1], text: m[2] });
        i++;
      }
      blocks.push({ type: "ol", items, start });
      continue;
    }
    // paragraph: consume until blank line / new block starter
    const buf: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !H1_RE.test(lines[i]) && !H2_RE.test(lines[i]) && !H3_RE.test(lines[i]) &&
      !UL_RE.test(lines[i]) && !OL_RE.test(lines[i]) && !QUOTE_RE.test(lines[i]) &&
      !HR_RE.test(lines[i]) && !FENCE_RE.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    blocks.push({ type: "p", lines: buf });
  }
  return blocks;
}

function renderCodeBlock(lines: string[], lang: string): React.ReactNode {
  return (
    <div className="md-pre" key={`code-${lang}-${lines[0]?.slice(0, 8) ?? ""}`}>
      <div className="md-pre-top">┌─[ {lang} ]{'─'.repeat(46)}</div>
      <pre className="md-pre-body">
        {lines.map((l, n) => <div key={n} className="md-pre-line">│ {l || " "}</div>)}
      </pre>
      <div className="md-pre-bot">└{'─'.repeat(52)}</div>
    </div>
  );
}

export function renderMarkdown(md: string): React.ReactNode[] {
  const blocks = parseBlocks(md);
  return blocks.map((b, idx) => {
    switch (b.type) {
      case "h1":
        return (
          <div key={idx} className="md-h1">
            <div>{renderInline(b.lines![0])}</div>
            <div className="md-h1-rule">{'═'.repeat(60)}</div>
          </div>
        );
      case "h2":
        return (
          <div key={idx} className="md-h2">
            <span className="md-h2-marker">## </span>{renderInline(b.lines![0])}
          </div>
        );
      case "h3":
        return (
          <div key={idx} className="md-h3">
            <span className="md-h3-marker">### </span>{renderInline(b.lines![0])}
          </div>
        );
      case "p":
        return (
          <p key={idx} className="md-p">
            {b.lines!.map((l, n) => <span key={n}>{n > 0 && " "}{renderInline(l)}</span>)}
          </p>
        );
      case "ul":
        return (
          <ul key={idx} className="md-list">
            {b.items!.map((it, n) => (
              <li key={n} className="md-li"><span className="md-li-marker">{it.marker === "-" ? "·" : it.marker}</span> {renderInline(it.text)}</li>
            ))}
          </ul>
        );
      case "ol":
        return (
          <ol key={idx} className="md-list" start={b.start}>
            {b.items!.map((it, n) => (
              <li key={n} className="md-li"><span className="md-li-marker">{it.marker}.</span> {renderInline(it.text)}</li>
            ))}
          </ol>
        );
      case "quote":
        return (
          <blockquote key={idx} className="md-quote">
            {b.lines!.map((l, n) => <div key={n} className="md-quote-line">│ {renderInline(l)}</div>)}
          </blockquote>
        );
      case "hr":
        return <div key={idx} className="md-hr">{'─'.repeat(60)}</div>;
      case "code":
        return renderCodeBlock(b.lines!, b.lang!);
    }
  });
}
