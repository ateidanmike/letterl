/**
 * Letter bodies are stored as a small, safe subset of HTML written by the rich
 * text editor. Older letters hold plain text; every reader goes through
 * `bodyToHtml`, which accepts both, so nothing needs migrating.
 */

const BLOCK_START = /^\s*<(p|ul|ol|h[1-3]|blockquote)[\s>]/i;

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "a",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "blockquote",
  "span",
  "mark",
]);

/** Tags whose content is dropped along with the tag. */
const DROP_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "template",
  "head",
  "title",
]);

const COLOR_VALUE =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)|[a-z]{3,20})$/i;
const ALIGN_VALUE = /^(left|center|right|justify)$/i;
const SAFE_HREF = /^(https?:|mailto:|tel:)/i;

/** True when a stored body was written by the rich text editor. */
export function isHtmlBody(body: string | null | undefined): boolean {
  return BLOCK_START.test(body ?? "");
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Turn plain text (old letters, AI output) into editor paragraphs. */
export function plainTextToHtml(text: string): string {
  const normalized = (text ?? "").replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return "";
  return normalized
    .split(/\n{2,}/)
    .map((para) => `<p>${para.split("\n").map(escapeHtml).join("<br>")}</p>`)
    .join("");
}

/** Safe HTML for any stored body, plain text or rich. */
export function bodyToHtml(body: string | null | undefined): string {
  if (!body) return "";
  return isHtmlBody(body) ? sanitizeHtml(body) : plainTextToHtml(body);
}

function filterStyle(style: string, tag: string): string {
  const out: string[] = [];
  for (const decl of style.split(";")) {
    const idx = decl.indexOf(":");
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim();
    if ((prop === "color" || prop === "background-color") && COLOR_VALUE.test(value)) {
      out.push(`${prop}: ${value}`);
    } else if (
      prop === "text-align" &&
      ALIGN_VALUE.test(value) &&
      /^(p|h[1-3]|li|blockquote)$/.test(tag)
    ) {
      out.push(`${prop}: ${value.toLowerCase()}`);
    }
  }
  return out.join("; ");
}

/**
 * Keep only the tags and styles the editor can produce. Shared letters are
 * shown to anyone with the link, so this runs on every render of a body.
 */
export function sanitizeHtml(html: string): string {
  if (typeof DOMParser === "undefined") {
    // No DOM (server render): fall back to the text alone.
    return plainTextToHtml(stripTags(html));
  }
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out = doc.createElement("div");
  copyClean(doc.body, out, doc);
  return out.innerHTML;
}

function copyClean(from: Node, to: HTMLElement, doc: Document, root = to) {
  from.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      // Whitespace between blocks would show as blank lines (bodies render pre-wrap).
      if (!text.trim() && (to === root || /^(UL|OL)$/.test(to.tagName))) return;
      to.appendChild(doc.createTextNode(text));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) return;
    if (!ALLOWED_TAGS.has(tag)) {
      // Unknown wrapper (div, font, …): keep what is inside it.
      copyClean(el, to, doc, root);
      return;
    }
    const clean = doc.createElement(tag);
    const style = el.getAttribute("style");
    if (style) {
      const kept = filterStyle(style, tag);
      if (kept) clean.setAttribute("style", kept);
    }
    if (tag === "a") {
      const href = (el.getAttribute("href") ?? "").trim();
      if (SAFE_HREF.test(href)) {
        clean.setAttribute("href", href);
        clean.setAttribute("target", "_blank");
        clean.setAttribute("rel", "noopener noreferrer nofollow");
      }
    }
    copyClean(el, clean, doc, root);
    to.appendChild(clean);
  });
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h[1-3]|blockquote)>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text of a body, paragraphs separated by blank lines. For the AI tools. */
export function bodyToPlainText(body: string | null | undefined): string {
  if (!body) return "";
  if (!isHtmlBody(body)) return body;
  return htmlToBlocks(bodyToHtml(body))
    .map((block) => {
      const text = block.runs.map((r) => r.text).join("");
      if (block.type === "bullet") return `• ${text}`;
      if (block.type === "ordered") return `${block.index}. ${text}`;
      return text;
    })
    .join("\n\n")
    .replace(/\n\n(?=(• |\d+\. ))/g, "\n");
}

const CLOSING_LINE =
  /^(yours\s+(sincerely|faithfully|truly)|sincerely|regards|kind regards|best regards|warm regards|yours)[,.]?$/i;

/** True when the body already ends with a sign-off such as "Yours faithfully,". */
export function bodyEndsWithClosing(body: string | null | undefined): boolean {
  const lines = bodyToPlainText(body)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return CLOSING_LINE.test(lines[lines.length - 1] ?? "");
}

export type TextRunSpec = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  link?: string;
  /** A line break inside the paragraph, in place of text. */
  break?: boolean;
};

export type BlockSpec = {
  type: "paragraph" | "heading" | "bullet" | "ordered" | "quote";
  level?: number;
  /** 1-based position within an ordered list. */
  index?: number;
  align?: "left" | "center" | "right" | "justify";
  runs: TextRunSpec[];
};

/**
 * Flatten editor HTML into paragraphs of styled runs, for exporters that
 * cannot take HTML (Word). Expects sanitized HTML.
 */
export function htmlToBlocks(html: string): BlockSpec[] {
  if (typeof DOMParser === "undefined") {
    return stripTags(html)
      .split(/\n{2,}/)
      .map((text) => ({ type: "paragraph" as const, runs: [{ text }] }));
  }
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks: BlockSpec[] = [];

  const alignOf = (el: HTMLElement): BlockSpec["align"] => {
    const a = el.style.textAlign;
    return a === "center" || a === "right" || a === "justify" || a === "left" ? a : undefined;
  };

  const collectRuns = (node: Node, style: Omit<TextRunSpec, "text">, runs: TextRunSpec[]) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? "";
        if (text) runs.push({ ...style, text });
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        runs.push({ text: "", break: true });
        return;
      }
      // Nested lists inside a list item are handled by the list walker.
      if (tag === "ul" || tag === "ol") return;
      const next = { ...style };
      if (tag === "strong" || tag === "b") next.bold = true;
      if (tag === "em" || tag === "i") next.italic = true;
      if (tag === "u") next.underline = true;
      if (tag === "s") next.strike = true;
      if (tag === "a" && el.getAttribute("href")) {
        next.link = el.getAttribute("href")!;
        next.underline = true;
      }
      if (el.style.color) next.color = toHex(el.style.color) ?? next.color;
      if (tag === "mark") next.highlight = toHex(el.style.backgroundColor) ?? "#fef08a";
      else if (el.style.backgroundColor)
        next.highlight = toHex(el.style.backgroundColor) ?? next.highlight;
      collectRuns(el, next, runs);
    });
  };

  const walk = (nodes: ArrayLike<Node>) => {
    Array.from(nodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent ?? "";
        if (text.trim()) blocks.push({ type: "paragraph", runs: [{ text }] });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        let index = 0;
        el.childNodes.forEach((li) => {
          if (
            li.nodeType !== Node.ELEMENT_NODE ||
            (li as HTMLElement).tagName.toLowerCase() !== "li"
          )
            return;
          index += 1;
          const item = li as HTMLElement;
          const runs: TextRunSpec[] = [];
          // A list item holds one or more paragraphs; join them with breaks.
          const paras = Array.from(item.children).filter((c) => c.tagName.toLowerCase() === "p");
          if (paras.length) {
            paras.forEach((p, i) => {
              if (i > 0) runs.push({ text: "", break: true });
              collectRuns(p, {}, runs);
            });
          } else {
            collectRuns(item, {}, runs);
          }
          blocks.push({
            type: tag === "ul" ? "bullet" : "ordered",
            index,
            align: alignOf((paras[0] as HTMLElement | undefined) ?? item),
            runs,
          });
          Array.from(item.children)
            .filter((c) => /^(ul|ol)$/i.test(c.tagName))
            .forEach((nested) => walk([nested]));
        });
        return;
      }
      if (tag === "blockquote") {
        const before = blocks.length;
        walk(el.childNodes);
        for (let i = before; i < blocks.length; i++) {
          if (blocks[i].type === "paragraph") blocks[i].type = "quote";
        }
        return;
      }
      const runs: TextRunSpec[] = [];
      collectRuns(el, {}, runs);
      if (/^h[1-3]$/.test(tag)) {
        blocks.push({ type: "heading", level: Number(tag[1]), align: alignOf(el), runs });
      } else if (tag === "p") {
        blocks.push({ type: "paragraph", align: alignOf(el), runs });
      } else if (runs.some((r) => r.text.trim())) {
        blocks.push({ type: "paragraph", runs });
      }
    });
  };

  walk(doc.body.childNodes);
  return blocks;
}

/** Normalise a CSS colour to #rrggbb; null if it cannot be read. */
export function toHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  if (hex) {
    const h = hex[1];
    return h.length === 3 ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : `#${h}`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(v);
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0"))
      .join("")}`;
  }
  return null;
}

/** True when a body has no visible text. */
export function isBodyEmpty(body: string | null | undefined): boolean {
  return !bodyToPlainText(body).trim();
}
