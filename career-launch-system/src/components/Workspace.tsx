import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronLeft, ChevronRight, FileText, Home, Library, Lock, MoreHorizontal, PanelLeft,
  Plus, Search, Settings, Share2, Star, Trash2, Inbox, Calendar,
} from "lucide-react";

type BlockType = "text" | "h1" | "h2" | "h3" | "todo" | "bullet" | "quote";
type Block = { id: string; type: BlockType; text: string; checked?: boolean };
type Page = { id: string; title: string; icon: string; blocks: Block[]; updated: number; fav?: boolean };

const uid = () => Math.random().toString(36).slice(2, 10);
const STORE = "workspace-pages-v1";

const seed = (): Page[] => [
  {
    id: uid(), title: "Getting started", icon: "📘", updated: Date.now(),
    blocks: [
      { id: uid(), type: "text", text: "Welcome to your workspace. Every line is a block — click anywhere and start typing." },
      { id: uid(), type: "h2", text: "Try these" },
      { id: uid(), type: "todo", text: "Press Enter to make a new block", checked: true },
      { id: uid(), type: "todo", text: "Type / at the start of a line to change its type" },
      { id: uid(), type: "todo", text: "Backspace on an empty block removes it" },
      { id: uid(), type: "quote", text: "Plan in one place, finish in one place." },
    ],
  },
  { id: uid(), title: "Career launch system", icon: "🚀", updated: Date.now(), blocks: [{ id: uid(), type: "text", text: "" }] },
  { id: uid(), title: "Job tracker", icon: "📋", updated: Date.now(), blocks: [{ id: uid(), type: "text", text: "" }] },
];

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

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

export function Workspace() {
  const [pages, setPages] = useState<Page[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<{ blockId: string; filter: string } | null>(null);
  const focusRef = useRef<{ id: string; end: boolean } | null>(null);
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const raw = localStorage.getItem(STORE);
    const p: Page[] = raw ? JSON.parse(raw) : seed();
    setPages(p);
    setActiveId(p[0]?.id ?? "");
    if (window.innerWidth < 768) setOpen(false);
  }, []);
  useEffect(() => { if (pages.length) localStorage.setItem(STORE, JSON.stringify(pages)); }, [pages]);

  const page = pages.find((p) => p.id === activeId);

  useEffect(() => {
    const f = focusRef.current;
    if (!f) return;
    const el = refs.current[f.id];
    if (el) {
      el.focus();
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(!f.end ? true : false);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
    }
    focusRef.current = null;
  });

  const pick = (id: string) => { setActiveId(id); if (window.innerWidth < 768) setOpen(false); };

  const update = (fn: (p: Page) => Page) =>
    setPages((ps) => ps.map((p) => (p.id === activeId ? { ...fn(p), updated: Date.now() } : p)));

  const setBlock = (id: string, patch: Partial<Block>) =>
    update((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));

  const newPage = () => {
    const p: Page = { id: uid(), title: "", icon: "📄", updated: Date.now(), blocks: [{ id: uid(), type: "text", text: "" }] };
    setPages((ps) => [p, ...ps]);
    setActiveId(p.id);
  };

  const deletePage = (id: string) => {
    setPages((ps) => {
      const next = ps.filter((p) => p.id !== id);
      if (id === activeId) setActiveId(next[0]?.id ?? "");
      return next.length ? next : seed();
    });
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, b: Block, i: number) => {
    if (!page) return;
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
      const nb: Block = { id: uid(), type: carry, text: "" };
      update((p) => { const bl = [...p.blocks]; bl.splice(i + 1, 0, nb); return { ...p, blocks: bl }; });
      focusRef.current = { id: nb.id, end: false };
    } else if (e.key === "Backspace" && !el.textContent) {
      e.preventDefault();
      if (b.type !== "text") { setBlock(b.id, { type: "text" }); return; }
      if (page.blocks.length > 1) {
        const prev = page.blocks[i - 1] ?? page.blocks[i + 1];
        update((p) => ({ ...p, blocks: p.blocks.filter((x) => x.id !== b.id) }));
        if (prev) focusRef.current = { id: prev.id, end: true };
      }
    } else if (e.key === "ArrowUp" && i > 0) {
      focusRef.current = { id: page.blocks[i - 1]!.id, end: true }; e.preventDefault(); setPages((p) => [...p]);
    } else if (e.key === "ArrowDown" && i < page.blocks.length - 1) {
      focusRef.current = { id: page.blocks[i + 1]!.id, end: true }; e.preventDefault(); setPages((p) => [...p]);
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

  const filtered = pages.filter((p) => (p.title || "Untitled").toLowerCase().includes(query.toLowerCase()));
  const favs = pages.filter((p) => p.fav);

  const NavRow = ({ p }: { p: Page }) => (
    <div
      onClick={() => pick(p.id)}
      className={`group flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-sm transition-colors hover:bg-sidebar-accent ${p.id === activeId ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : ""}`}
    >
      <span className="w-5 text-center text-sm">{p.icon}</span>
      <span className="flex-1 truncate">{p.title || "Untitled"}</span>
      <button onClick={(e) => { e.stopPropagation(); deletePage(p.id); }} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground" aria-label="Delete page">
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {open && <div onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-background/60 md:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 md:static flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-200 ${open ? "w-60" : "w-0 overflow-hidden border-r-0"}`}>
        <div className="flex items-center gap-2 px-3 pt-3 pb-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-primary text-xs font-bold text-primary-foreground">J</div>
          <span className="flex-1 truncate text-sm font-medium text-sidebar-accent-foreground">Jaime's Workspace</span>
          <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-sidebar-accent" aria-label="Close sidebar"><PanelLeft className="h-4 w-4" /></button>
          <button onClick={newPage} className="rounded p-1 hover:bg-sidebar-accent" aria-label="New page"><Plus className="h-4 w-4" /></button>
        </div>
        <div className="px-2">
          <div className="flex items-center gap-2 rounded-md border border-sidebar-border bg-background/40 px-2 py-1">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <kbd className="rounded bg-muted px-1 text-[10px] text-muted-foreground">Ctrl+K</kbd>
          </div>
        </div>
        <nav className="mt-2 space-y-0.5 px-2 text-sm">
          {[[Home, "Home"], [Inbox, "Inbox"], [Library, "Library"], [Calendar, "Calendar"], [Settings, "Settings"]].map(([I, l]) => {
            const Icon = I as typeof Home;
            return <div key={l as string} className="flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent"><Icon className="h-4 w-4" />{l as string}</div>;
          })}
        </nav>
        <div className="mt-4 flex-1 overflow-y-auto px-2">
          {favs.length > 0 && (<>
            <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Favorites</p>
            {favs.map((p) => <NavRow key={"f" + p.id} p={p} />)}
            <div className="h-4" />
          </>)}
          <div className="flex items-center justify-between px-2 pb-1">
            <p className="text-xs font-medium text-muted-foreground">Private</p>
            <button onClick={newPage} className="text-muted-foreground hover:text-foreground" aria-label="Add page"><Plus className="h-3.5 w-3.5" /></button>
          </div>
          {filtered.map((p) => <NavRow key={p.id} p={p} />)}
          <button onClick={newPage} className="mt-1 flex h-7 w-full items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-sidebar-accent"><Plus className="h-4 w-4" />New page</button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-11 shrink-0 items-center gap-2 px-3 text-sm">
          {!open && <button onClick={() => setOpen(true)} className="rounded p-1 hover:bg-accent" aria-label="Open sidebar"><PanelLeft className="h-4 w-4" /></button>}
          <ChevronLeft className="h-4 w-4 text-muted-foreground" /><ChevronRight className="h-4 w-4 text-muted-foreground" />
          <span className="truncate">{page?.icon} {page?.title || "Untitled"}</span>
          <span className="flex items-center gap-1 text-muted-foreground"><Lock className="h-3 w-3" />Private</span>
          <div className="flex-1" />
          {page && <span className="hidden text-muted-foreground sm:inline">Edited {ago(page.updated)}</span>}
          <button className="flex items-center gap-1 rounded px-2 py-1 hover:bg-accent"><Share2 className="h-3.5 w-3.5" />Share</button>
          {page && <button onClick={() => update((p) => ({ ...p, fav: !p.fav }))} className="rounded p-1 hover:bg-accent" aria-label="Favorite">
            <Star className={`h-4 w-4 ${page.fav ? "fill-primary text-primary" : ""}`} />
          </button>}
          <button className="rounded p-1 hover:bg-accent" aria-label="More"><MoreHorizontal className="h-4 w-4" /></button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {page && (
            <div key={page.id} className="mx-auto max-w-3xl px-8 pt-12 pb-[30vh] sm:px-24 sm:pt-20">
              <button
                onClick={() => { const e = ["📄","📘","🚀","📋","🧠","🎯","🗂️","✨","🍔","🏀"]; update((p) => ({ ...p, icon: e[(e.indexOf(p.icon) + 1) % e.length] ?? "📄" })); }}
                className="mb-2 rounded p-1 text-6xl leading-none hover:bg-accent" aria-label="Change icon"
              >{page.icon}</button>
              <div
                contentEditable suppressContentEditableWarning data-placeholder="Untitled"
                className="mb-4 text-4xl font-bold"
                onInput={(e) => update((p) => ({ ...p, title: e.currentTarget.textContent ?? "" }))}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); focusRef.current = { id: page.blocks[0]?.id ?? "", end: false }; setPages((p) => [...p]); } }}
                ref={(el) => { if (el && el.textContent !== page.title && document.activeElement !== el) el.textContent = page.title; }}
              />
              {page.blocks.map((b, i) => (
                <div key={b.id} className="group relative flex items-start gap-2 py-0.5">
                  <button
                    onClick={() => { const nb: Block = { id: uid(), type: "text", text: "" }; update((p) => { const bl = [...p.blocks]; bl.splice(i + 1, 0, nb); return { ...p, blocks: bl }; }); focusRef.current = { id: nb.id, end: false }; }}
                    className="absolute -left-7 top-1.5 rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100" aria-label="Add block"
                  ><Plus className="h-4 w-4" /></button>
                  {b.type === "todo" && (
                    <input type="checkbox" checked={!!b.checked} onChange={(e) => setBlock(b.id, { checked: e.target.checked })} className="mt-2 h-4 w-4 accent-primary" />
                  )}
                  {b.type === "bullet" && <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-foreground" />}
                  <div
                    ref={(el) => { refs.current[b.id] = el; if (el && document.activeElement !== el && el.textContent !== b.text) el.textContent = b.text; }}
                    contentEditable suppressContentEditableWarning
                    data-placeholder={i === 0 && page.blocks.length === 1 ? "Type '/' for commands" : b.type.startsWith("h") ? "Heading" : b.type === "todo" ? "To-do" : ""}
                    onFocus={(e) => { if (!e.currentTarget.textContent) e.currentTarget.dataset["placeholder"] ||= "Type '/' for commands"; }}
                    onInput={(e) => onInput(b, e.currentTarget)}
                    onKeyDown={(e) => onKey(e, b, i)}
                    className={`min-w-0 flex-1 whitespace-pre-wrap break-words ${styles[b.type]} ${b.type === "todo" && b.checked ? "text-muted-foreground line-through" : ""}`}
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
              <div className="h-24 cursor-text" onClick={() => { const last = page.blocks[page.blocks.length - 1]; if (last) focusRef.current = { id: last.id, end: true }; setPages((p) => [...p]); }} />
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><FileText className="h-3 w-3" />{page.blocks.length} blocks</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
