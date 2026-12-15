"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import { useEffect, useRef } from "react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { Image } from "@tiptap/extension-image";
import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import { uploadMediaDirect } from "@/lib/client/uploadMedia";

const lowlight = createLowlight(common);

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
}

const TEXT_COLOR_SWATCHES = ["#F5F5F8", "#2EC5F0", "#6C3CE9", "#EF4444", "#22C55E", "#F59E0B"];
const HIGHLIGHT_SWATCHES = ["#FDE68A", "#BBF7D0", "#BFDBFE", "#FBCFE8", "#DDD6FE"];

const FONT_FAMILIES = [
  { label: "Default", value: "" },
  { label: "Satoshi", value: "Satoshi, sans-serif" },
  { label: "Cabinet Grotesk", value: "'Cabinet Grotesk', sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
];

const FONT_SIZES = [
  { label: "Small", value: "14px" },
  { label: "Normal", value: "16px" },
  { label: "Large", value: "20px" },
  { label: "X-Large", value: "24px" },
  { label: "Huge", value: "32px" },
];

export default function RichTextEditor({ content, onChange }: RichTextEditorProps) {
  const lastSyncedContent = useRef(content);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      TextStyleKit.configure({
        fontSize: {},
        fontFamily: {},
        color: {},
        backgroundColor: {},
      }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Link.configure({ openOnClick: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image,
      CodeBlockLowlight.configure({ lowlight }),
    ],
    content,
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      lastSyncedContent.current = html;
      onChange(html);
    },
    editorProps: {
      attributes: {
        class:
          "min-h-[300px] w-full rounded-b-xl border border-t-0 border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 text-[var(--text-primary)] outline-none prose prose-invert max-w-none",
      },
    },
  });

  useEffect(() => {
    if (!editor || content === lastSyncedContent.current) return;
    lastSyncedContent.current = content;
    editor.commands.setContent(content || "", { emitUpdate: false });
  }, [content, editor]);

  if (!editor) {
    return (
      <div className="tgo-rich-editor-initialising" role="status" aria-live="polite">
        <span className="tgo-rich-editor-initialising-line" />
        <span>Preparing the writing surface…</span>
      </div>
    );
  }

  function setLink() {
    const previousUrl = editor?.getAttributes("link").href;
    const url = window.prompt("Enter URL", previousUrl || "");
    if (url === null) return;
    if (url === "") {
      editor?.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor?.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  async function insertImage() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      const altText = window.prompt("Describe this image for accessibility (required):", "");
      if (!altText || !altText.trim()) {
        window.alert("Alt text is required for every image.");
        return;
      }

      try {
        const uploaded = await uploadMediaDirect(file, "blog");
        editor?.chain().focus().setImage({ src: uploaded.url, alt: altText.trim() }).run();
      } catch {
        window.alert("Image upload failed. Please try again.");
      }
    };

    input.click();
  }

  return (
    <div className="rounded-xl shadow-sm">
      <div className="flex flex-wrap items-center gap-1.5 rounded-t-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 shadow-inner">
        <select
          onChange={(event) => {
            if (event.target.value) {
              editor.chain().focus().setFontFamily(event.target.value).run();
            } else {
              editor.chain().focus().unsetFontFamily().run();
            }
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
          defaultValue=""
        >
          {FONT_FAMILIES.map((font) => (
            <option key={font.label} value={font.value}>
              {font.label}
            </option>
          ))}
        </select>

        <select
          onChange={(event) => editor.chain().focus().setFontSize(event.target.value).run()}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
          defaultValue="16px"
        >
          {FONT_SIZES.map((size) => (
            <option key={size.value} value={size.value}>
              {size.label}
            </option>
          ))}
        </select>

        <Divider />

        <ToolbarButton active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          B
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          I
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          U
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
          S
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}>
          Code
        </ToolbarButton>

        <Divider />

        <ToolbarButton active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
          H1
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          H2
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          H3
        </ToolbarButton>

        <Divider />

        <ToolbarButton active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          • List
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          1. List
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          Quote
        </ToolbarButton>
        <ToolbarButton active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
          Code Block
        </ToolbarButton>

        <Divider />

        <ToolbarButton active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
          Left
        </ToolbarButton>
        <ToolbarButton active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
          Center
        </ToolbarButton>
        <ToolbarButton active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
          Right
        </ToolbarButton>
        <ToolbarButton active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()}>
          Justify
        </ToolbarButton>

        <Divider />

        <ToolbarButton active={editor.isActive("link")} onClick={setLink}>
          Link
        </ToolbarButton>
        <ToolbarButton active={false} onClick={insertImage}>
          Image
        </ToolbarButton>
        <ToolbarButton
          active={false}
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          Clear
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          active={false}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          Insert Table
        </ToolbarButton>
        <ToolbarButton active={false} onClick={() => editor.chain().focus().addColumnAfter().run()}>
          +Col
        </ToolbarButton>
        <ToolbarButton active={false} onClick={() => editor.chain().focus().deleteColumn().run()}>
          -Col
        </ToolbarButton>
        <ToolbarButton active={false} onClick={() => editor.chain().focus().addRowAfter().run()}>
          +Row
        </ToolbarButton>
        <ToolbarButton active={false} onClick={() => editor.chain().focus().deleteRow().run()}>
          -Row
        </ToolbarButton>
        <ToolbarButton active={false} onClick={() => editor.chain().focus().deleteTable().run()}>
          Del Table
        </ToolbarButton>

        <Divider />

        <span className="text-xs text-[var(--text-muted)] font-mono uppercase">Color</span>
        {TEXT_COLOR_SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => editor.chain().focus().setColor(color).run()}
            className="h-5 w-5 rounded-full border border-[var(--border-subtle)] hover:scale-110 transition-transform"
            style={{ backgroundColor: color }}
            aria-label={`Set text color to ${color}`}
          />
        ))}
        <input
          type="color"
          onChange={(event) => editor.chain().focus().setColor(event.target.value).run()}
          className="h-6 w-7 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
          aria-label="Custom text color"
        />

        <Divider />

        <span className="text-xs text-[var(--text-muted)] font-mono uppercase">Highlight</span>
        {HIGHLIGHT_SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => editor.chain().focus().setBackgroundColor(color).run()}
            className="h-5 w-5 rounded-full border border-[var(--border-subtle)] hover:scale-110 transition-transform"
            style={{ backgroundColor: color }}
            aria-label={`Set highlight color to ${color}`}
          />
        ))}
        <button
          type="button"
          onClick={() => editor.chain().focus().unsetBackgroundColor().run()}
          className="rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
        >
          None
        </button>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}

function ToolbarButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
        active
          ? "brand-gradient-bg text-base-950 shadow-sm"
          : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />;
}
