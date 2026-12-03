import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { emptyBlock, type Block, type BlockType } from "@/lib/blocks";

const COMMANDS: { type: BlockType; label: string; hint: string }[] = [
  { type: "text", label: "Text", hint: "Plain paragraph" },
  { type: "h1", label: "Heading 1", hint: "Big section heading" },
  { type: "h2", label: "Heading 2", hint: "Medium heading" },
  { type: "h3", label: "Heading 3", hint: "Small heading" },
  { type: "todo", label: "To-do list", hint: "Track tasks" },
  { type: "bullet", label: "Bulleted list", hint: "Simple list" },
  { type: "quote", label: "Quote", hint: "Capture a quote" },
];

const styles: Record<BlockType, string> = {
  text: "text-base leading-7",
  h1: "text-3xl font-bold mt-6 mb-1",
  h2: "text-2xl font-semibold mt-5 mb-1",
  h3: "text-xl font-semibold mt-4",
  todo: "text-base leading-7",
  bullet: "text-base leading-7",
  quote: "text-lg leading-7 border-l-[3px] border-foreground pl-4",
};

const matches = (c: { type: string; label: string }, f: string) =>
  (c.label + " " + c.type).toLowerCase().replace(/[^a-z0-9 ]/g, "").includes(f.replace(/[^a-z0-9]/g, ""));

export function BlockEditor({
  blocks, onChange, focusFirstSignal, compact,
}: { blocks: Block[]; onChange: (b: Block[]) => void; focusFirstSignal?: number; compact?: boolean }) {
  const [menu, setMenu] = useState<{ blockId: string; filter: string } | null>(null);
  const [, force] = useState(0);
  const focusRef = useRef<{ id: string; end: boolean } | null>(null);
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const list = blocks.length ? blocks : [emptyBlock()];

  useEffect(() => {
    if (focusFirstSignal && list[0]) { focusRef.current = { id: list[0].id, end: false }; force((n) => n + 1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFirstSignal]);

  useEffect(() => {
    const f = focusRef.current;
    if (!f) return;
    const el = refs.current[f.id];
    if (el) {
      el.focus();
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(!f.end);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
    }
    focusRef.current = null;
  });

  const setBlock = (id: string, patch: Partial<Block>) => onChange(list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const insertAfter = (i: number, nb: Block) => { const bl = [...list]; bl.splice(i + 1, 0, nb); onChange(bl); focusRef.current = { id: nb.id, end: false }; };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, b: Block, i: number) => {
    const el = e.currentTarget;
    if (menu && e.key === "Escape") { setMenu(null); return; }
    if (menu && e.key === "Enter") {
      e.preventDefault();
      const match = COMMANDS.filter((c) => matches(c, menu.filter))[0];
      if (match) { el.textContent = ""; setBlock(b.id, { type: match.type, text: "" }); focusRef.current = { id: b.id, end: true }; }
      setMenu(null);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const carry: BlockType = b.type === "todo" || b.type === "bullet" ? b.type : "text";
      if ((b.type === "todo" || b.type === "bullet") && !el.textContent) { setBlock(b.id, { type: "text" }); return; }
      insertAfter(i, emptyBlock(carry));
    } else if (e.key === "Backspace" && !el.textContent) {
      e.preventDefault();
      if (b.type !== "text") { setBlock(b.id, { type: "text" }); return; }
      if (list.length > 1) {
        const prev = list[i - 1] ?? list[i + 1];
        onChange(list.filter((x) => x.id !== b.id));
        if (prev) focusRef.current = { id: prev.id, end: true };
      }
    } else if (e.key === "ArrowUp" && i > 0) {
      focusRef.current = { id: list[i - 1]!.id, end: true }; e.preventDefault(); force((n) => n + 1);
    } else if (e.key === "ArrowDown" && i < list.length - 1) {
      focusRef.current = { id: list[i + 1]!.id, end: true }; e.preventDefault(); force((n) => n + 1);
    }
  };

  const onInput = (b: Block, el: HTMLDivElement) => {
    const t = el.textContent ?? "";
    if (t.startsWith("/")) setMenu({ blockId: b.id, filter: t.slice(1).toLowerCase() });
    else if (menu) setMenu(null);
    const md: [string, BlockType][] = [["# ", "h1"], ["## ", "h2"], ["### ", "h3"], ["[] ", "todo"], ["- ", "bullet"], ["> ", "quote"]];
    for (const [k, type] of md) if (t === k) { el.textContent = ""; setBlock(b.id, { type, text: "" }); return; }
    setBlock(b.id, { text: t });
  };

  return (
    <div>
      {list.map((b, i) => (
        <div key={b.id} className="group relative flex items-start gap-2 py-0.5">
          {!compact && (
            <button onClick={() => insertAfter(i, emptyBlock())}
              className="absolute -left-7 top-1.5 hidden rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100 sm:block" aria-label="Add block">
              <Plus className="h-4 w-4" />
            </button>
          )}
          {b.type === "todo" && (
            <input type="checkbox" checked={!!b.checked} onChange={(e) => setBlock(b.id, { checked: e.target.checked })} className="mt-2 h-4 w-4 accent-primary" />
          )}
          {b.type === "bullet" && <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-foreground" />}
          <div
            ref={(el) => { refs.current[b.id] = el; if (el && document.activeElement !== el && el.textContent !== b.text) el.textContent = b.text; }}
            contentEditable suppressContentEditableWarning
            data-placeholder={i === 0 && list.length === 1 ? "Type '/' for commands" : b.type.startsWith("h") ? "Heading" : b.type === "todo" ? "To-do" : ""}
            onInput={(e) => onInput(b, e.currentTarget)}
            onKeyDown={(e) => onKey(e, b, i)}
            className={`min-w-0 flex-1 whitespace-pre-wrap break-words outline-none ${styles[b.type]} ${b.type === "todo" && b.checked ? "text-muted-foreground line-through" : ""}`}
          />
          {menu?.blockId === b.id && (
            <div className="absolute left-0 top-full z-20 mt-1 w-64 rounded-lg border border-border bg-popover p-1 shadow-2xl">
              <p className="px-2 py-1 text-xs text-muted-foreground">Basic blocks</p>
              {COMMANDS.filter((c) => matches(c, menu.filter)).map((c) => (
                <button key={c.type}
                  onMouseDown={(e) => { e.preventDefault(); const el = refs.current[b.id]; if (el) el.textContent = ""; setBlock(b.id, { type: c.type, text: "" }); setMenu(null); focusRef.current = { id: b.id, end: true }; }}
                  className="flex w-full flex-col items-start rounded px-2 py-1.5 text-left hover:bg-accent">
                  <span className="text-sm">{c.label}</span>
                  <span className="text-xs text-muted-foreground">{c.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <div className={compact ? "h-6 cursor-text" : "h-24 cursor-text"} onClick={() => { const last = list[list.length - 1]; if (last) { focusRef.current = { id: last.id, end: true }; force((n) => n + 1); } }} />
    </div>
  );
}
