// /lyrics — AI lyrics writer (Phase 2).
// Writes original lyrics from a topic, genre, mood and language,
// then lets the user edit them, transform selected lines, undo,
// save a draft, or send the lyrics to /create. Nothing here is
// faked: every word comes from the lyrics API or the user.
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Info,
  Languages,
  Loader2,
  PenLine,
  Save,
  Send,
  Sparkles,
  Undo2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";
import { fetchWithRetry } from "@/lib/fetchRetry";
import type { LyricsAction, LyricsOutput } from "@/lib/ai/types";

const LANGUAGES = ["Nepali", "Hindi", "English", "Other"];
const TARGET_LANGUAGES = ["Nepali", "Hindi", "English"];
const LENGTH_OPTIONS = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
] as const;
type LyricsLength = (typeof LENGTH_OPTIONS)[number]["value"];

const DRAFTS_KEY = "tunecraft-lyrics-drafts";
const SEND_KEY = "tunecraft-send-to-create";

type Version = { title: string; content: string; styleTags: string[] };

type LocalDraft = {
  id: string;
  title: string;
  content: string;
  language: string;
  genre: string;
  mood: string;
  styleTags: string[];
  savedAt: string;
};

const LINE_ACTIONS: { action: LyricsAction; label: string; hint: string }[] = [
  { action: "rewrite", label: "Rewrite", hint: "Rewrite the selected lines in a fresh way." },
  { action: "rhyme", label: "Rhyme better", hint: "Make the selected lines rhyme better." },
  { action: "simplify", label: "Make simpler", hint: "Use simpler words in the selected lines." },
  { action: "extend", label: "Extend", hint: "Add more lines after the selection." },
  { action: "chorus", label: "Write chorus", hint: "Write a catchy chorus for these lyrics." },
];

const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent";
const labelClass = "mb-1.5 block text-sm font-medium";

function readLocalDrafts(): LocalDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is LocalDraft =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as LocalDraft).id === "string" &&
            typeof (item as LocalDraft).content === "string",
        )
      : [];
  } catch {
    return [];
  }
}

// Small built-in rhyme families, used only when the AI lyrics
// service is not configured — labelled honestly in the UI.
const LOCAL_RHYMES: Record<string, string[]> = {
  love: ["dove", "above", "of", "glove"],
  heart: ["start", "part", "apart", "art"],
  night: ["light", "bright", "flight", "right"],
  day: ["way", "stay", "say", "away"],
  home: ["roam", "foam", "dome"],
  maya: ["chhaya", "kaya", "maya"],
  mutu: ["phutu", "sutu"],
  rato: ["bato", "mato", "kato"],
  phool: ["bhool", "chool"],
  joon: ["toon", "moon", "soon"],
};

function localRhymes(word: string): string[] {
  const key = word.trim().toLowerCase();
  if (LOCAL_RHYMES[key]) return LOCAL_RHYMES[key];
  const ending = key.slice(-3);
  const found = Object.entries(LOCAL_RHYMES)
    .filter(([base]) => base.endsWith(ending) || ending.endsWith(base.slice(-2)))
    .flatMap(([, words]) => words);
  return [...new Set(found)].slice(0, 8);
}

function localTitles(topicText: string, lyricsText: string): string[] {
  const source = (topicText || lyricsText.split("\n").find((l) => l.trim() && !l.startsWith("[")) || "my song").trim();
  const short = source.split(/\s+/).slice(0, 4).join(" ");
  return [
    short,
    `${short} (My Song)`,
    `Song of ${short}`,
    `${short} — TuneCraft Mix`,
  ];
}

export default function LyricsPage() {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [topic, setTopic] = useState("");
  const [genre, setGenre] = useState("");
  const [mood, setMood] = useState("");
  const [language, setLanguage] = useState("Nepali");
  const [length, setLength] = useState<LyricsLength>("medium");

  const [title, setTitle] = useState("");
  const [styleTags, setStyleTags] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [hasLyrics, setHasLyrics] = useState(false);

  const [writing, setWriting] = useState(false);
  const [transforming, setTransforming] = useState<LyricsAction | null>(null);
  const [translateLanguage, setTranslateLanguage] = useState("English");
  const [notice, setNotice] = useState<{ kind: "setup" | "busy" | "error"; message: string } | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [rhymeWord, setRhymeWord] = useState("");
  const [helperBusy, setHelperBusy] = useState<"rhymes" | "titles" | "hooks" | null>(null);
  const [helperResults, setHelperResults] = useState<string[]>([]);
  const [helperNote, setHelperNote] = useState<string | null>(null);

  // Version history: the last 10 versions, newest last.
  const [history, setHistory] = useState<Version[]>([]);

  function pushVersion() {
    if (!hasLyrics) return;
    setHistory((prev) => [...prev, { title, content, styleTags }].slice(-10));
  }

  function handleUndo() {
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return prev;
      setTitle(last.title);
      setContent(last.content);
      setStyleTags(last.styleTags);
      return prev.slice(0, -1);
    });
  }

  async function handleWrite() {
    if (!topic.trim() || writing) return;
    setWriting(true);
    setNotice(null);
    setDraftNote(null);
    try {
      const res = await fetchWithRetry("/api/lyrics/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          genre: genre.trim(),
          mood: mood.trim(),
          language,
          length,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (LyricsOutput & { error?: string; message?: string })
        | null;
      if (!res.ok || !data) {
        if (res.status === 503 && data?.error === "setup") {
          setNotice({
            kind: "setup",
            message:
              "The lyrics service is not set up yet. Add a Gemini or Groq API key in Vercel (GEMINI_API_KEY or GROQ_API_KEY).",
          });
        } else if (res.status === 502) {
          setNotice({ kind: "busy", message: "The lyrics service is busy — try again." });
        } else {
          setNotice({
            kind: "error",
            message: data?.message ?? "Could not write lyrics. Please try again.",
          });
        }
        return;
      }
      pushVersion();
      setTitle(data.title);
      setStyleTags(data.styleTags ?? []);
      setContent(data.content);
      setHasLyrics(true);
    } catch {
      setNotice({ kind: "error", message: "Could not reach the lyrics service. Check your connection and try again." });
    } finally {
      setWriting(false);
    }
  }

  /** Transform the selected text, or the whole lyrics when nothing is selected. */
  async function handleTransform(action: LyricsAction) {
    if (!content.trim() || transforming) return;
    const el = textareaRef.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    const hasSelection = Boolean(el) && end > start;
    const target = hasSelection ? content.slice(start, end) : content;
    if (!target.trim()) return;
    if (action === "translate" && !translateLanguage) return;

    setTransforming(action);
    setNotice(null);
    try {
      const res = await fetchWithRetry("/api/lyrics/transform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          content: target,
          ...(action === "translate" ? { targetLanguage: translateLanguage } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        content?: string;
        error?: string;
        message?: string;
      } | null;
      if (!res.ok || !data || typeof data.content !== "string") {
        if (res.status === 503 && data?.error === "setup") {
          setNotice({
            kind: "setup",
            message:
              "The lyrics service is not set up yet. Add a Gemini or Groq API key in Vercel (GEMINI_API_KEY or GROQ_API_KEY).",
          });
        } else if (res.status === 502) {
          setNotice({ kind: "busy", message: "The lyrics service is busy — try again." });
        } else {
          setNotice({
            kind: "error",
            message: data?.message ?? "Could not change those lines. Please try again.",
          });
        }
        return;
      }
      pushVersion();
      const next = hasSelection
        ? content.slice(0, start) + data.content + content.slice(end)
        : data.content;
      setContent(next);
      // Put the cursor back around the changed text.
      const caretStart = hasSelection ? start : 0;
      const caretEnd = hasSelection ? start + data.content.length : data.content.length;
      window.setTimeout(() => {
        const ta = textareaRef.current;
        if (ta) {
          ta.focus();
          ta.setSelectionRange(caretStart, caretEnd);
        }
      }, 0);
    } catch {
      setNotice({ kind: "error", message: "Could not reach the lyrics service. Check your connection and try again." });
    } finally {
      setTransforming(null);
    }
  }

  async function handleHelper(kind: "rhymes" | "titles" | "hooks") {
    const input =
      kind === "rhymes" ? rhymeWord.trim() : content.trim() || topic.trim();
    if (!input || helperBusy) return;
    setHelperBusy(kind);
    setHelperNote(null);
    setHelperResults([]);
    try {
      const res = await fetchWithRetry("/api/lyrics/transform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: kind, content: input }),
      });
      const data = (await res.json().catch(() => null)) as {
        content?: string;
        error?: string;
        message?: string;
      } | null;
      if (res.ok && data && typeof data.content === "string") {
        setHelperResults(
          data.content
            .split("\n")
            .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
            .filter(Boolean)
            .slice(0, 12),
        );
        return;
      }
      // AI not configured/busy: honest local fallback.
      const fallback =
        kind === "rhymes"
          ? localRhymes(input)
          : kind === "titles"
            ? localTitles(topic, content)
            : [];
      setHelperResults(fallback);
      setHelperNote(
        fallback.length > 0
          ? "AI helper is not available right now — these are simple built-in suggestions."
          : "AI helper is not available right now, and no built-in suggestions match. Try another word.",
      );
    } catch {
      const fallback =
        kind === "rhymes"
          ? localRhymes(input)
          : kind === "titles"
            ? localTitles(topic, content)
            : [];
      setHelperResults(fallback);
      setHelperNote(
        "Could not reach the AI helper — these are simple built-in suggestions.",
      );
    } finally {
      setHelperBusy(null);
    }
  }

  async function handleSaveDraft() {
    if (!content.trim() || savingDraft) return;
    setSavingDraft(true);
    setDraftNote(null);
    const draftTitle = title.trim() || "Untitled lyrics";
    const supabase = createClient();
    if (supabase) {
      try {
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          const { error } = await supabase.from("lyrics_drafts").insert({
            owner_id: data.user.id,
            title: draftTitle,
            content,
            language,
            genre: genre.trim() || null,
            mood: mood.trim() || null,
            style_tags: styleTags,
          });
          if (!error) {
            setDraftNote("Draft saved to your account.");
            setSavingDraft(false);
            return;
          }
        }
      } catch {
        // Fall through to saving on this device.
      }
    }
    // No account, or the account save failed: keep it on this device.
    const drafts: LocalDraft[] = [
      {
        id: crypto.randomUUID(),
        title: draftTitle,
        content,
        language,
        genre: genre.trim(),
        mood: mood.trim(),
        styleTags,
        savedAt: new Date().toISOString(),
      },
      ...readLocalDrafts(),
    ].slice(0, 20);
    try {
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
      setDraftNote("Draft saved on this device — no account needed.");
    } catch {
      setDraftNote("Could not save the draft on this device (storage is full or unavailable).");
    }
    setSavingDraft(false);
  }

  function handleSendToCreate() {
    if (!content.trim()) return;
    try {
      localStorage.setItem(
        SEND_KEY,
        JSON.stringify({ title: title.trim() || "Untitled lyrics", lyrics: content }),
      );
    } catch {
      // Storage unavailable — the lyrics stay here.
    }
    router.push("/create");
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Lyrics writer
        </h1>
        <p className="mt-2 text-muted">
          Give a topic, genre and mood — AI writes original structured lyrics with a title and
          style tags. Then edit any line, or send the lyrics straight to the Create page.
        </p>

        {/* Writer form */}
        <section
          aria-label="Write lyrics"
          className="mt-8 rounded-2xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="topic" className={labelClass}>
                Topic
              </label>
              <input
                id="topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="A song about the hills at sunrise, missing home…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="genre" className={labelClass}>
                Genre
              </label>
              <input
                id="genre"
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Folk, pop, ballad…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="mood" className={labelClass}>
                Mood
              </label>
              <input
                id="mood"
                type="text"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                placeholder="Hopeful, calm, joyful…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="language" className={labelClass}>
                Language
              </label>
              <select
                id="language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className={inputClass}
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <fieldset>
              <legend className={labelClass}>Length</legend>
              <div className="flex gap-2" role="group" aria-label="Lyrics length">
                {LENGTH_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLength(option.value)}
                    aria-pressed={length === option.value}
                    className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors duration-200 ${
                      length === option.value
                        ? "border-violet-accent bg-violet-accent/10 text-foreground"
                        : "border-border bg-background text-muted hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <button
            type="button"
            onClick={handleWrite}
            disabled={!topic.trim() || writing}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {writing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden />
            )}
            {writing ? "Writing lyrics…" : "Write lyrics"}
          </button>
          {writing && (
            <p role="status" className="mt-3 text-sm text-muted">
              Writing lyrics…
            </p>
          )}
        </section>

        {notice && (
          <div
            role="note"
            className={`mt-5 flex items-start gap-3 rounded-xl border p-4 text-sm ${
              notice.kind === "setup"
                ? "border-amber-400/40 bg-amber-400/10"
                : "border-border bg-surface"
            }`}
          >
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
            <p>{notice.message}</p>
          </div>
        )}

        {/* Lyrics result */}
        {hasLyrics && (
          <section
            aria-label="Your lyrics"
            className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <label htmlFor="lyrics-title" className={labelClass}>
              Title
            </label>
            <input
              id="lyrics-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled lyrics"
              className={inputClass}
            />

            {styleTags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Style tags">
                {styleTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <label htmlFor="style-tags" className={`${labelClass} mt-4`}>
              Style tags (comma-separated)
            </label>
            <input
              id="style-tags"
              type="text"
              value={styleTags.join(", ")}
              onChange={(e) =>
                setStyleTags(
                  e.target.value
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                )
              }
              placeholder="folk, acoustic, hopeful"
              className={inputClass}
            />

            <label htmlFor="lyrics-content" className={`${labelClass} mt-4`}>
              Lyrics — select any lines, then use an action below. With no selection, the
              action applies to all of the lyrics.
            </label>
            <textarea
              id="lyrics-content"
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={14}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
            />

            {/* Line actions */}
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Line actions">
              {LINE_ACTIONS.map(({ action, label, hint }) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => void handleTransform(action)}
                  disabled={!content.trim() || transforming !== null}
                  title={hint}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {transforming === action ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <PenLine className="h-4 w-4" aria-hidden />
                  )}
                  {label}
                </button>
              ))}
              <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm">
                <Languages className="h-4 w-4 text-muted" aria-hidden />
                <label htmlFor="translate-language" className="sr-only">
                  Translate to
                </label>
                <select
                  id="translate-language"
                  value={translateLanguage}
                  onChange={(e) => setTranslateLanguage(e.target.value)}
                  className="bg-transparent text-sm outline-none"
                >
                  {TARGET_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleTransform("translate")}
                  disabled={!content.trim() || transforming !== null}
                  className="font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {transforming === "translate" ? "Translating…" : "Translate"}
                </button>
              </span>
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-sm font-medium transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4" aria-hidden />
                Undo{history.length > 0 ? ` (${history.length})` : ""}
              </button>
            </div>
            {transforming && (
              <p role="status" className="mt-3 text-sm text-muted">
                Changing those lines…
              </p>
            )}

            {/* Rhyme + title helpers */}
            <div className="mt-6 rounded-xl border border-border bg-background p-4">
              <h3 className="font-display text-sm font-semibold">
                Songwriter helpers
              </h3>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <label htmlFor="rhyme-word" className={labelClass}>
                    Word to rhyme
                  </label>
                  <input
                    id="rhyme-word"
                    type="text"
                    value={rhymeWord}
                    onChange={(e) => setRhymeWord(e.target.value)}
                    placeholder="maya, heart, joon…"
                    className={inputClass}
                  />
                </div>
                <button
                  type="button"
                  disabled={!rhymeWord.trim() || helperBusy !== null}
                  onClick={() => void handleHelper("rhymes")}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {helperBusy === "rhymes" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden />
                  )}
                  Find rhymes
                </button>
                <button
                  type="button"
                  disabled={(!content.trim() && !topic.trim()) || helperBusy !== null}
                  onClick={() => void handleHelper("titles")}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {helperBusy === "titles" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden />
                  )}
                  Title ideas
                </button>
                <button
                  type="button"
                  disabled={(!content.trim() && !topic.trim()) || helperBusy !== null}
                  onClick={() => void handleHelper("hooks")}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {helperBusy === "hooks" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden />
                  )}
                  Hook ideas
                </button>
              </div>
              {helperResults.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2" role="status" aria-label="Helper suggestions">
                  {helperResults.map((result) => (
                    <button
                      key={result}
                      type="button"
                      title="Use as song title"
                      onClick={() => setTitle(result)}
                      className="rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-sm transition-colors duration-200 hover:border-violet-accent/60"
                    >
                      {result}
                    </button>
                  ))}
                </div>
              )}
              {helperNote && (
                <p role="status" className="mt-2 text-xs text-muted">
                  {helperNote}
                </p>
              )}
              <p className="mt-2 text-xs text-muted">
                Tap a title suggestion to use it as the song title. Hook ideas are catchy lines you can paste into your chorus.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 border-t border-border pt-5">
              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                disabled={!content.trim() || savingDraft}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-5 py-3 text-sm font-semibold transition-colors duration-200 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                {savingDraft ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Save className="h-4 w-4" aria-hidden />
                )}
                {savingDraft ? "Saving draft…" : "Save draft"}
              </button>
              <button
                type="button"
                onClick={handleSendToCreate}
                disabled={!content.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" aria-hidden />
                Send to Create
              </button>
            </div>
            {draftNote && (
              <p role="status" className="mt-3 text-sm text-emerald-400">
                {draftNote}
              </p>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
