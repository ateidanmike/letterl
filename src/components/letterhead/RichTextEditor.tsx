import { useEffect, useRef, useState } from "react";
import { useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { bodyToHtml } from "@/lib/letterhead/rich-text";
import { FONTS } from "@/lib/letterhead/types";

/**
 * The letter body editor. Returns the TipTap editor so the toolbar, which sits
 * outside the scaled page, and the page itself can share it.
 */
export function useLetterBodyEditor(body: string, onChange: (html: string) => void) {
  const lastEmitted = useRef<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        code: false,
        codeBlock: false,
        horizontalRule: false,
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          protocols: ["http", "https", "mailto", "tel"],
        },
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "Start typing your letter…" }),
    ],
    content: bodyToHtml(body),
    editorProps: {
      attributes: { "aria-label": "Letter body", spellcheck: "true" },
    },
    onUpdate: ({ editor }) => {
      const html = editor.isEmpty ? "" : editor.getHTML();
      lastEmitted.current = html;
      onChangeRef.current(html);
    },
  });

  // Text set from outside (AI tools, revert, loading) replaces the content.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (body === lastEmitted.current) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if (current === body) return;
    // The first content (the saved letter) is not an undo step; later outside changes are.
    const first = lastEmitted.current === null;
    lastEmitted.current = body;
    editor
      .chain()
      .setMeta("addToHistory", !first)
      .setContent(bodyToHtml(body), { emitUpdate: false })
      .run();
  }, [body, editor]);

  return editor;
}

const TEXT_COLORS = ["#0f172a", "#475569", "#dc2626", "#ea580c", "#16a34a", "#0067ec", "#7c3aed"];
const HIGHLIGHTS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#fed7aa"];
const SIZES = [9, 10, 11, 12, 13, 14, 16];

type ToolbarProps = {
  editor: Editor | null;
  fontFamily: string;
  fontSize: number;
  onFontFamily: (font: string) => void;
  onFontSize: (size: number) => void;
  brandColors?: string[];
};

export function RichTextToolbar({
  editor,
  fontFamily,
  fontSize,
  onFontFamily,
  onFontSize,
  brandColors = [],
}: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      return {
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        link: e.isActive("link"),
        highlight: e.isActive("highlight"),
        block: e.isActive("heading", { level: 1 })
          ? "h1"
          : e.isActive("heading", { level: 2 })
            ? "h2"
            : e.isActive("heading", { level: 3 })
              ? "h3"
              : "p",
        align:
          (["center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ??
          "left",
        color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      };
    },
  });

  const chain = () => editor?.chain().focus();
  const disabled = !editor;
  const colors = Array.from(new Set([...brandColors, ...TEXT_COLORS])).slice(0, 9);

  const setLink = () => {
    if (!editor) return;
    const prev = (editor.getAttributes("link").href as string | undefined) ?? "";
    const url = window.prompt("Link address (leave empty to remove)", prev || "https://");
    if (url === null) return;
    if (!url.trim() || url.trim() === "https://") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      // One scrolling row on phones so it doesn't cover the letter; wraps on wider screens.
      className="flex items-center gap-1 overflow-x-auto border-2 border-[var(--nb-ink)] bg-card p-1.5 shadow-[3px_3px_0_0_var(--nb-ink)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&>*]:shrink-0"
    >
      <Tool label="Undo" onClick={() => chain()?.undo().run()} disabled={!state?.canUndo}>
        <Undo2 className="h-4 w-4" />
      </Tool>
      <Tool label="Redo" onClick={() => chain()?.redo().run()} disabled={!state?.canRedo}>
        <Redo2 className="h-4 w-4" />
      </Tool>
      <Divider />
      <select
        aria-label="Font"
        value={fontFamily}
        onChange={(e) => onFontFamily(e.target.value)}
        className="h-8 max-w-[8.5rem] rounded border bg-background px-1.5 text-xs"
        style={{ fontFamily }}
      >
        {FONTS.map((f) => (
          <option key={f} value={f} style={{ fontFamily: f }}>
            {f}
          </option>
        ))}
      </select>
      <select
        aria-label="Font size"
        value={fontSize}
        onChange={(e) => onFontSize(Number(e.target.value))}
        className="h-8 rounded border bg-background px-1.5 text-xs"
      >
        {SIZES.map((s) => (
          <option key={s} value={s}>
            {s} pt
          </option>
        ))}
      </select>
      <select
        aria-label="Paragraph style"
        value={state?.block ?? "p"}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") chain()?.setParagraph().run();
          else
            chain()
              ?.setHeading({ level: Number(v[1]) as 1 | 2 | 3 })
              .run();
        }}
        className="h-8 rounded border bg-background px-1.5 text-xs"
      >
        <option value="p">Normal</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <Divider />
      <Tool
        label="Bold"
        active={state?.bold}
        onClick={() => chain()?.toggleBold().run()}
        disabled={disabled}
      >
        <Bold className="h-4 w-4" />
      </Tool>
      <Tool
        label="Italic"
        active={state?.italic}
        onClick={() => chain()?.toggleItalic().run()}
        disabled={disabled}
      >
        <Italic className="h-4 w-4" />
      </Tool>
      <Tool
        label="Underline"
        active={state?.underline}
        onClick={() => chain()?.toggleUnderline().run()}
        disabled={disabled}
      >
        <UnderlineIcon className="h-4 w-4" />
      </Tool>
      <Tool
        label="Strikethrough"
        active={state?.strike}
        onClick={() => chain()?.toggleStrike().run()}
        disabled={disabled}
      >
        <Strikethrough className="h-4 w-4" />
      </Tool>
      <Swatches
        label="Text colour"
        icon={
          <span className="flex flex-col items-center leading-none">
            <span className="text-[13px] font-extrabold">A</span>
            <span
              className="mt-px h-1 w-4 rounded-sm"
              style={{ background: state?.color || "#0f172a" }}
            />
          </span>
        }
        colors={colors}
        disabled={disabled}
        onPick={(c) => chain()?.setColor(c).run()}
        onClear={() => chain()?.unsetColor().run()}
      />
      <Swatches
        label="Highlight"
        icon={<Highlighter className="h-4 w-4" />}
        active={state?.highlight}
        colors={HIGHLIGHTS}
        disabled={disabled}
        onPick={(c) => chain()?.setHighlight({ color: c }).run()}
        onClear={() => chain()?.unsetHighlight().run()}
      />
      <Divider />
      <Tool
        label="Align left"
        active={state?.align === "left"}
        onClick={() => chain()?.setTextAlign("left").run()}
        disabled={disabled}
      >
        <AlignLeft className="h-4 w-4" />
      </Tool>
      <Tool
        label="Align centre"
        active={state?.align === "center"}
        onClick={() => chain()?.setTextAlign("center").run()}
        disabled={disabled}
      >
        <AlignCenter className="h-4 w-4" />
      </Tool>
      <Tool
        label="Align right"
        active={state?.align === "right"}
        onClick={() => chain()?.setTextAlign("right").run()}
        disabled={disabled}
      >
        <AlignRight className="h-4 w-4" />
      </Tool>
      <Tool
        label="Justify"
        active={state?.align === "justify"}
        onClick={() => chain()?.setTextAlign("justify").run()}
        disabled={disabled}
      >
        <AlignJustify className="h-4 w-4" />
      </Tool>
      <Divider />
      <Tool
        label="Bulleted list"
        active={state?.bullet}
        onClick={() => chain()?.toggleBulletList().run()}
        disabled={disabled}
      >
        <List className="h-4 w-4" />
      </Tool>
      <Tool
        label="Numbered list"
        active={state?.ordered}
        onClick={() => chain()?.toggleOrderedList().run()}
        disabled={disabled}
      >
        <ListOrdered className="h-4 w-4" />
      </Tool>
      <Tool label="Link" active={state?.link} onClick={setLink} disabled={disabled}>
        <Link2 className="h-4 w-4" />
      </Tool>
      <Tool
        label="Clear formatting"
        onClick={() => chain()?.unsetAllMarks().clearNodes().run()}
        disabled={disabled}
      >
        <RemoveFormatting className="h-4 w-4" />
      </Tool>
    </div>
  );
}

function Divider() {
  return <span aria-hidden className="mx-0.5 h-6 w-px bg-border" />;
}

function Tool({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      // Keep the text selection in the editor when a button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded transition-colors disabled:opacity-40 ${
        active ? "bg-secondary text-secondary-foreground" : "hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

function Swatches({
  label,
  icon,
  colors,
  active,
  disabled,
  onPick,
  onClear,
}: {
  label: string;
  icon: React.ReactNode;
  colors: string[];
  active?: boolean;
  disabled?: boolean;
  onPick: (color: string) => void;
  onClear: () => void;
}) {
  /** Where the open palette sits on screen; null when closed. Fixed, so a scrolling toolbar can't clip it. */
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const open = pos !== null;
  const ref = useRef<HTMLDivElement>(null);

  const toggle = () => {
    if (open) return setPos(null);
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const width = colors.length * 28 + 64;
    setPos({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      top: rect.bottom + 4,
    });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setPos(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPos(null);
    const dismiss = () => setPos(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <Tool label={label} active={active || open} disabled={disabled} onClick={toggle}>
        {icon}
      </Tool>
      {open && (
        <div
          role="menu"
          aria-label={label}
          style={pos ?? undefined}
          className="fixed z-50 flex w-max gap-1 rounded border-2 border-[var(--nb-ink)] bg-card p-1.5 shadow-[3px_3px_0_0_var(--nb-ink)]"
        >
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              role="menuitem"
              title={c}
              aria-label={`${label} ${c}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(c);
                setPos(null);
              }}
              className="h-6 w-6 rounded border border-black/20"
              style={{ background: c }}
            />
          ))}
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onClear();
              setPos(null);
            }}
            className="h-6 rounded border px-1.5 text-[10px] font-bold"
          >
            None
          </button>
        </div>
      )}
    </div>
  );
}
