"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { FormState, NoteInput } from "@/app/actions";
import { Badge, Button, cx, Input, Textarea, timeAgo } from "./ui";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ChevronDownIcon, MessageSquareIcon, Share2Icon } from "lucide-react";
import { Message } from "./forms";
import { getRecaptchaToken } from "./recaptcha";

export type NoteView = {
  id: string;
  authorName: string;
  quote: string;
  body: string;
  status: "open" | "resolved" | "applied";
  articleVersion: number | null;
  createdAt: string;
};

type Scope = "team" | "public";
type Panel = "share" | "notes" | null;

type ReviewState = {
  notes: NoteView[];
  mode: Scope;
  currentVersion: number | null;
  addNote: (input: NoteInput) => Promise<FormState>;
  setStatus?: (noteId: string, status: "open" | "resolved") => Promise<void>;
  toLesson?: (noteId: string, scope: "writing" | "business" | "qa" | "research") => Promise<void>;
  deleteNote?: (noteId: string) => Promise<void>;
  quote: string;
  setQuote: (q: string) => void;
  body: string;
  setBody: (b: string) => void;
  name: string;
  setName: (n: string) => void;
  loadName: () => void;
  showAll: boolean;
  setShowAll: (v: boolean) => void;
  active: string | null;
  setActive: (id: string | null) => void;
  state: FormState;
  setState: (s: FormState) => void;
  pending: boolean;
  start: (fn: () => void | Promise<void>) => void;
  busyNote: string | null;
  setBusyNote: (id: string | null) => void;
  panel: Panel;
  setPanel: (p: Panel) => void;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
};

const ReviewCtx = createContext<ReviewState | null>(null);
const useReview = () => {
  const ctx = useContext(ReviewCtx);
  if (!ctx) throw new Error("Review parts must be inside ReviewScope.");
  return ctx;
};

const NAME_KEY = "agenticseo.reviewerName";

/** Wraps the first match of each quote in a <mark>. Only matches inside one text node (good enough for most selections). */
function highlight(root: HTMLElement, notes: NoteView[]) {
  root.querySelectorAll("mark[data-note]").forEach((m) => m.replaceWith(...Array.from(m.childNodes)));
  root.normalize();
  for (const n of notes) {
    if (!n.quote || n.status !== "open") continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node.textContent ?? "";
      const i = text.indexOf(n.quote);
      if (i === -1) continue;
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + n.quote.length);
      const mark = document.createElement("mark");
      mark.dataset.note = n.id;
      mark.className = "cursor-pointer rounded bg-amber-100 px-0.5";
      range.surroundContents(mark);
      break;
    }
  }
}

/**
 * Holds the review state (notes, the note being written, which panel is open) for a ticket page.
 * The article, the header buttons and the side panel all read it, so a selection in the article starts a note in the panel.
 */
export function ReviewScope({
  children,
  notes,
  mode,
  currentVersion,
  addNote,
  setStatus,
  toLesson,
  deleteNote,
}: {
  children: ReactNode;
  notes: NoteView[];
  mode: Scope;
  currentVersion: number | null;
  addNote: (input: NoteInput) => Promise<FormState>;
  setStatus?: (noteId: string, status: "open" | "resolved") => Promise<void>;
  toLesson?: (noteId: string, scope: "writing" | "business" | "qa" | "research") => Promise<void>;
  deleteNote?: (noteId: string) => Promise<void>;
}) {
  const [quote, setQuote] = useState("");
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const [busyNote, setBusyNote] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const loadName = () => {
    if (name) return;
    try {
      setName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {
      /* storage blocked */
    }
  };
  const value: ReviewState = {
    notes,
    mode,
    currentVersion,
    addNote,
    setStatus,
    toLesson,
    deleteNote,
    quote,
    setQuote,
    body,
    setBody,
    name,
    setName,
    loadName,
    showAll,
    setShowAll,
    active,
    setActive,
    state,
    setState,
    pending,
    start,
    busyNote,
    setBusyNote,
    panel,
    setPanel,
    textRef,
  };
  return <ReviewCtx.Provider value={value}>{children}</ReviewCtx.Provider>;
}

/** The article: read-only. Select text to start a note. Notes are highlighted; a click opens the notes panel. */
export function ReviewArticle({ html, title }: { html: string; title: string }) {
  const { notes, setQuote, setActive, setPanel, textRef } = useReview();
  const articleRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [popup, setPopup] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    if (articleRef.current) highlight(articleRef.current, notes);
  }, [html, notes]);

  const onMouseUp = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? "";
    if (!sel || !text || text.length < 3 || !articleRef.current?.contains(sel.anchorNode)) return setPopup(null);
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const box = wrapRef.current!.getBoundingClientRect();
    setPopup({ x: rect.left - box.left + rect.width / 2, y: rect.top - box.top - 36, text: text.slice(0, 500) });
  };

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <article
        className="prose-article"
        onMouseUp={onMouseUp}
        onClick={(e) => {
          const m = (e.target as HTMLElement).closest("mark[data-note]") as HTMLElement | null;
          if (m) {
            setActive(m.dataset.note!);
            setPanel("notes");
            setTimeout(() => document.getElementById(`note-${m.dataset.note}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 150);
          }
        }}
      >
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        <div ref={articleRef} dangerouslySetInnerHTML={{ __html: html }} />
      </article>
      {popup && (
        <button
          type="button"
          className="absolute z-10 -translate-x-1/2 rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white shadow"
          style={{ left: popup.x, top: Math.max(0, popup.y) }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setQuote(popup.text);
            setPanel("notes");
            setPopup(null);
            window.getSelection()?.removeAllRanges();
            setTimeout(() => textRef.current?.focus(), 150);
          }}
        >
          + Add note
        </button>
      )}
    </div>
  );
}

/** Note writer and the notes list. Used in the notes panel and in the public review page. */
function NotesBody() {
  const { notes, mode, currentVersion, addNote, setStatus, toLesson, deleteNote, quote, setQuote, body, setBody, name, setName, loadName, showAll, setShowAll, active, state, setState, pending, start, busyNote, setBusyNote, textRef } = useReview();
  const router = useRouter();
  const open = notes.filter((n) => n.status === "open");
  const shown = showAll ? notes : open;

  const submit = () =>
    start(async () => {
      if (mode === "public") {
        try {
          localStorage.setItem(NAME_KEY, name);
        } catch {
          /* private mode */
        }
      }
      const recaptchaToken = mode === "public" ? await getRecaptchaToken("review_note") : "";
      const res = await addNote({ authorName: name, quote, body, recaptchaToken });
      setState(res);
      if (res?.ok) {
        setBody("");
        setQuote("");
        router.refresh();
      }
    });

  const noteAction = (id: string, fn: () => Promise<void>) => {
    setBusyNote(id);
    start(async () => {
      await fn();
      setBusyNote(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-3">
        <div className="mb-2 text-sm font-semibold">Add a note</div>
        <p className="mb-2 text-xs text-muted-foreground">Select text in the article to point at it, or write a general note.</p>
        {mode === "public" && (
          <Input className="mb-2" placeholder="Your name" value={name} onFocus={loadName} onChange={(e) => setName(e.target.value)} maxLength={80} />
        )}
        {quote && (
          <div className="mb-2 flex items-start gap-2 rounded bg-amber-50 p-2 text-xs text-amber-900">
            <span className="line-clamp-3 flex-1">&ldquo;{quote}&rdquo;</span>
            <button type="button" className="text-muted-foreground" onClick={() => setQuote("")}>
              ✕
            </button>
          </div>
        )}
        <Textarea ref={textRef} onFocus={mode === "public" ? loadName : undefined} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What should change, and why?" maxLength={2000} />
        <div className="mt-2 flex items-center gap-2">
          <Button type="button" size="sm" disabled={pending || !body.trim()} onClick={submit}>
            {pending ? "Saving..." : "Add note"}
          </Button>
          <Message state={state} />
        </div>
      </div>

      <div className="rounded-lg border bg-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold">
            Notes <span className="font-normal text-muted-foreground">({open.length} open)</span>
          </span>
          {notes.length > open.length && (
            <button type="button" className="text-xs text-brand-700 underline" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Only open" : `Show all ${notes.length}`}
            </button>
          )}
        </div>
        {shown.length === 0 && <p className="text-xs text-muted-foreground">No {showAll ? "" : "open "}notes yet.</p>}
        <ul className="max-h-[60vh] space-y-2 overflow-auto">
          {shown.map((n) => (
            <li
              key={n.id}
              id={`note-${n.id}`}
              className={cx("rounded-md border p-2 text-sm", active === n.id ? "border-amber-400 bg-amber-50" : "border-border", n.status !== "open" && "opacity-60")}
            >
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{n.authorName}</span>
                <span>{timeAgo(n.createdAt)}</span>
                {n.articleVersion != null && n.articleVersion !== currentVersion && <Badge>on v{n.articleVersion}</Badge>}
                {n.status === "resolved" && <Badge color="green">resolved</Badge>}
                {n.status === "applied" && <Badge color="indigo">applied by writer</Badge>}
              </div>
              {n.quote && <p className="mb-1 border-l-2 border-amber-300 pl-2 text-xs italic text-muted-foreground line-clamp-3">{n.quote}</p>}
              <p className="whitespace-pre-wrap">{n.body}</p>
              {mode === "team" && setStatus && toLesson && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {n.status === "open" ? (
                    <Button type="button" size="sm" variant="ghost" disabled={busyNote === n.id} onClick={() => noteAction(n.id, () => setStatus(n.id, "resolved"))}>
                      Resolve
                    </Button>
                  ) : (
                    <Button type="button" size="sm" variant="ghost" disabled={busyNote === n.id} onClick={() => noteAction(n.id, () => setStatus(n.id, "open"))}>
                      Reopen
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busyNote === n.id}
                    title="Save this note as a lesson. The writer follows it in every future article."
                    onClick={() => noteAction(n.id, () => toLesson(n.id, "writing"))}
                  >
                    Make it a lesson
                  </Button>
                  {deleteNote && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyNote === n.id}
                      onClick={() => window.confirm("Delete this note?") && noteAction(n.id, () => deleteNote(n.id))}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Header buttons "Share for review" and "Notes". Put them before Cancel in the ticket header. */
export function ReviewTriggers() {
  const { notes, setPanel } = useReview();
  const open = notes.filter((n) => n.status === "open").length;
  return (
    <>
      <Button type="button" variant="secondary" size="md" onClick={() => setPanel("share")}>
        <Share2Icon /> Share for review
      </Button>
      <Button type="button" variant="secondary" size="md" onClick={() => setPanel("notes")}>
        <MessageSquareIcon /> Notes
        <span className={cx("ml-1 rounded-full px-1.5 text-xs tabular-nums", open ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground")}>{open}</span>
      </Button>
    </>
  );
}

/** Side panel that opens from the header: the share tools, or the notes. */
export function ReviewSheet({ share }: { share: ReactNode }) {
  const { panel, setPanel } = useReview();
  return (
    <Sheet open={panel !== null} onOpenChange={(o) => !o && setPanel(null)}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{panel === "share" ? "Share for review" : "Notes"}</SheetTitle>
          <SheetDescription>{panel === "share" ? "Share the draft and use the notes." : "Notes from reviewers. Select text in the draft to add one."}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">{panel === "share" ? share : panel === "notes" ? <NotesBody /> : null}</div>
      </SheetContent>
    </Sheet>
  );
}

/** Public review page: the article and the notes side by side. */
export function ReviewBoard({
  html,
  title,
  notes,
  currentVersion,
  addNote,
  mode,
  setStatus,
  toLesson,
  deleteNote,
  toolbar,
}: {
  html: string;
  title: string;
  notes: NoteView[];
  currentVersion: number | null;
  addNote: (input: NoteInput) => Promise<FormState>;
  mode: "team" | "public";
  setStatus?: (noteId: string, status: "open" | "resolved") => Promise<void>;
  toLesson?: (noteId: string, scope: "writing" | "business" | "qa" | "research") => Promise<void>;
  deleteNote?: (noteId: string) => Promise<void>;
  toolbar?: ReactNode;
}) {
  return (
    <ReviewScope notes={notes} mode={mode} currentVersion={currentVersion} addNote={addNote} setStatus={setStatus} toLesson={toLesson} deleteNote={deleteNote}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ReviewArticle html={html} title={title} />
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start">
          {toolbar}
          <NotesBody />
        </aside>
      </div>
    </ReviewScope>
  );
}

/** Team tools for review: share link, AI summary of notes, revise with notes. */
export function ReviewToolbar({
  shareUrl,
  openCount,
  createLink,
  revokeLink,
  summarize,
  revise,
  busy,
}: {
  shareUrl: string | null;
  openCount: number;
  createLink: () => Promise<void>;
  revokeLink: () => Promise<void>;
  summarize: () => Promise<FormState>;
  revise: () => Promise<void>;
  busy: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [summary, setSummary] = useState<FormState>(null);
  const [copied, setCopied] = useState(false);
  const run = (fn: () => Promise<void>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <Collapsible defaultOpen className="rounded-lg border bg-muted/40 p-3">
        <CollapsibleTrigger className="group flex w-full items-center justify-between text-left text-sm font-semibold">
          Share link
          <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2">
          {shareUrl ? (
            <>
              <p className="mb-2 text-xs text-muted-foreground">Anyone with this link can read the draft and add notes. They cannot change it.</p>
              <div className="flex gap-2">
                <Input readOnly value={shareUrl} className="text-xs" onFocus={(e) => e.currentTarget.select()} />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <button type="button" className="mt-2 text-xs text-red-700 underline" disabled={pending} onClick={() => run(revokeLink)}>
                Turn off this link
              </button>
            </>
          ) : (
            <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => run(createLink)}>
              Create a review link
            </Button>
          )}
        </CollapsibleContent>
      </Collapsible>

      <Collapsible defaultOpen className="rounded-lg border bg-muted/40 p-3">
        <CollapsibleTrigger className="group flex w-full items-center justify-between text-left text-sm font-semibold">
          Use the notes
          <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" disabled={pending || openCount === 0} onClick={() => start(async () => setSummary(await summarize()))}>
              ✨ Summarize notes
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending || busy || openCount === 0}
              onClick={() => {
                if (window.confirm(`The writer revises the draft with ${openCount} open note(s), then QA checks it again. Continue?`)) run(revise);
              }}
            >
              Revise with {openCount} open note{openCount === 1 ? "" : "s"}
            </Button>
          </div>
          {summary?.message && (
            <div className={cx("max-h-72 overflow-auto whitespace-pre-wrap rounded bg-card p-2 text-xs", summary.ok ? "text-foreground" : "text-red-700")}>
              {summary.message}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
