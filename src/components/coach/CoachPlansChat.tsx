// Voice Coach practice plans, AI Instructor chat and guides.
// Plans and progress save on this device; the instructor chat
// uses /api/coach and sends recent practice stats so feedback is
// personal. No account needed for any of it.
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import {
  getCoachData,
  getServerCoachData,
  setActivePlan,
  subscribeCoach,
  togglePlanDay,
  voiceTypeEstimate,
} from "@/lib/coachData";
import { midiToName } from "@/lib/webaudio";

const buttonClass =
  "inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

// --- practice plans -----------------------------------------------------

type Plan = {
  id: string;
  name: string;
  days: number;
  blurb: string;
  tasks: string[];
};

const DAILY_TASKS = [
  "Warm-up routine (5 min), then pitch practice once. Aim to beat yesterday's score.",
  "Breathing 2 min + humming slides. Sing one favourite song slowly, note by note.",
  "Warm-up, then pitch practice with a higher start note. Hold each note steady.",
  "Lip trills + scale slides. Record yourself singing a chorus and listen back kindly.",
  "Warm-up + range finder. Sing songs inside your comfortable range only.",
  "Pitch practice twice. Focus on the notes you miss — hum them first, then sing.",
  "Rest day for the voice: gentle humming only, lots of water. Ask the AI Instructor one question.",
];

function planTasks(days: number): string[] {
  return Array.from({ length: days }, (_, i) => DAILY_TASKS[i % DAILY_TASKS.length]);
}

export const PLANS: Plan[] = [
  {
    id: "plan-7",
    name: "7-Day Starter",
    days: 7,
    blurb: "One week to build the daily habit.",
    tasks: planTasks(7),
  },
  {
    id: "plan-14",
    name: "14-Day Builder",
    days: 14,
    blurb: "Two weeks of steady pitch and breath work.",
    tasks: planTasks(14),
  },
  {
    id: "plan-30",
    name: "30-Day Singer",
    days: 30,
    blurb: "A full month to a stronger, steadier voice.",
    tasks: planTasks(30),
  },
];

export function PracticePlans() {
  const data = useSyncExternalStore(
    subscribeCoach,
    getCoachData,
    getServerCoachData,
  );
  const [openPlanId, setOpenPlanId] = useState<string>(
    data.activePlanId ?? "plan-7",
  );
  const plan = PLANS.find((p) => p.id === openPlanId) ?? PLANS[0];
  const doneDays = new Set(data.planProgress[plan.id] ?? []);
  const percent = Math.round((doneDays.size / plan.days) * 100);

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a practice plan">
        {PLANS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === plan.id}
            onClick={() => {
              setOpenPlanId(p.id);
              setActivePlan(p.id);
            }}
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors duration-200 ${
              p.id === plan.id
                ? "border-violet-accent bg-violet-accent/10 text-foreground"
                : "border-border bg-background text-muted hover:text-foreground"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">{plan.blurb}</p>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${plan.name} progress`}
      >
        <div
          className="h-full bg-gradient-brand transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p role="status" className="mt-2 text-sm text-muted">
        {doneDays.size} of {plan.days} days done ({percent}%).
        {percent === 100
          ? " Plan complete — well done! Start the next one."
          : " Tick each day when you finish it. Progress saves on this device."}
      </p>
      <ol className="mt-4 space-y-2">
        {plan.tasks.map((task, i) => {
          const day = i + 1;
          const done = doneDays.has(day);
          return (
            <li
              key={day}
              className="flex items-start gap-3 rounded-xl border border-border bg-background p-3 text-sm"
            >
              <input
                id={`${plan.id}-day-${day}`}
                type="checkbox"
                checked={done}
                onChange={() => togglePlanDay(plan.id, day)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-violet-500"
              />
              <label
                htmlFor={`${plan.id}-day-${day}`}
                className={done ? "text-muted line-through" : ""}
              >
                <strong>Day {day}:</strong> {task}
              </label>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// --- AI instructor chat ---------------------------------------------------

type ChatMessage = { role: "user" | "coach"; text: string };

const STARTERS = [
  "How do I sing high notes without shouting?",
  "My voice cracks on Pa. What exercise helps?",
  "Give me today's 10-minute practice.",
  "How do I improve my breath control?",
];

export function InstructorChat() {
  const data = useSyncExternalStore(
    subscribeCoach,
    getCoachData,
    getServerCoachData,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "coach",
      text: "Namaste! I am your AI singing instructor. Ask me anything about your voice — high notes, breath, pitch, daily practice. I can see your practice scores here, so my tips fit you.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, sending]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const next: ChatMessage[] = [...messages, { role: "user", text: trimmed }];
    setMessages(next);
    setDraft("");
    setSending(true);
    setNotice(null);
    const activePlan = PLANS.find((p) => p.id === data.activePlanId);
    const stats = {
      sessions: data.sessions,
      lastScore: data.lastScore ?? undefined,
      bestScore: data.bestScore ?? undefined,
      streak: data.bestStreak,
      rangeLow:
        data.rangeLowMidi !== null ? midiToName(data.rangeLowMidi) : undefined,
      rangeHigh:
        data.rangeHighMidi !== null
          ? midiToName(data.rangeHighMidi)
          : undefined,
      voiceType:
        data.rangeLowMidi !== null && data.rangeHighMidi !== null
          ? voiceTypeEstimate(data.rangeLowMidi, data.rangeHighMidi)
          : undefined,
      planName: activePlan?.name,
      planDay: activePlan
        ? (data.planProgress[activePlan.id]?.length ?? 0) + 1
        : undefined,
    };
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, stats }),
      });
      const body = (await res.json().catch(() => null)) as {
        reply?: string;
        message?: string;
      } | null;
      if (!res.ok || !body?.reply) {
        setNotice(
          body?.message ??
            "Your instructor is busy right now. Please try again.",
        );
        return;
      }
      setMessages([...next, { role: "coach", text: body.reply }]);
    } catch {
      setNotice("Could not reach your instructor. Check your connection.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <div
        ref={listRef}
        className="max-h-96 space-y-3 overflow-y-auto rounded-xl border border-border bg-background p-4"
        aria-label="Instructor chat messages"
        aria-live="polite"
      >
        {messages.map((message, i) => (
          <div
            key={i}
            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              message.role === "user"
                ? "ml-auto bg-gradient-brand text-white"
                : "bg-surface-2"
            }`}
          >
            {message.text}
          </div>
        ))}
        {sending && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Instructor is thinking…
          </p>
        )}
      </div>

      {messages.length <= 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {STARTERS.map((starter) => (
            <button
              key={starter}
              type="button"
              onClick={() => void send(starter)}
              className="rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium transition-colors duration-200 hover:text-foreground"
            >
              {starter}
            </button>
          ))}
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm"
        >
          {notice}
        </p>
      )}

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <label htmlFor="coach-input" className="sr-only">
          Ask your singing instructor
        </label>
        <input
          id="coach-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          placeholder="Ask about your voice… e.g. how to sing Sa to Sa smoothly"
          className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors duration-200 placeholder:text-muted focus:border-violet-accent"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className={buttonClass}
        >
          <Send className="h-4 w-4" aria-hidden /> Ask
        </button>
      </form>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        Your instructor uses your practice scores and range from this
        device to personalise tips. If singing hurts, rest your voice.
      </p>
    </div>
  );
}

// --- guides ----------------------------------------------------------------

const GUIDES: { title: string; body: string[] }[] = [
  {
    title: "Breathing for singing",
    body: [
      "Singing breath is low and quiet: your belly and ribs expand, your shoulders stay still. Breathe in through the nose for 4 counts, hold 4, then hiss out slowly on 'sss' for 8–12 counts.",
      "Longer, steadier out-breath = longer, steadier notes. Practise the hiss daily and watch the count grow.",
    ],
  },
  {
    title: "Posture",
    body: [
      "Stand tall like a string pulls the top of your head up. Feet apart, knees soft, chin level. A slumped chest squeezes the breath and flattens pitch.",
      "Singing sitting? Sit on the front half of the chair with a straight back.",
    ],
  },
  {
    title: "Pitch: singing in tune",
    body: [
      "Pitch improves by listening first, then singing. Hear the note in your head, hum it softly, then open to the vowel. The live pitch practice above shows your line against the target — small slides up or down fix most notes.",
      "Flat notes often mean low energy or low breath. Sharp notes often mean pushing. Aim for easy and steady.",
    ],
  },
  {
    title: "Rhythm and timing",
    body: [
      "Tap your foot or clap the beat while you sing. Practise with the metronome on the Learn page: start slow, and only speed up when every note lands cleanly.",
      "In Nepali folk and dohori, feeling the madal pattern helps your entries land on time.",
    ],
  },
  {
    title: "Vocal health",
    body: [
      "Water, sleep and gentle warm-ups protect your voice. Avoid shouting, whispering for long, and singing hard when you are sick.",
      "If your voice hurts, stays hoarse for more than a few days, or you keep losing your voice, rest it and see a doctor. Never push through pain.",
    ],
  },
  {
    title: "Practice habits that work",
    body: [
      "Ten focused minutes every day beats two hours once a week. Warm up first, practise one small thing, record yourself, and tick the day in your plan.",
      "Stop while it still feels good. Tomorrow's voice thanks you.",
    ],
  },
];

export function CoachGuides() {
  return (
    <div className="space-y-5">
      {GUIDES.map((guide) => (
        <article key={guide.title}>
          <h3 className="font-display text-base font-semibold">
            {guide.title}
          </h3>
          {guide.body.map((paragraph, i) => (
            <p key={i} className="mt-1 text-sm leading-relaxed text-muted">
              {paragraph}
            </p>
          ))}
        </article>
      ))}
    </div>
  );
}

// --- progress summary -------------------------------------------------------

export function CoachStatsBar() {
  const data = useSyncExternalStore(
    subscribeCoach,
    getCoachData,
    getServerCoachData,
  );
  const items: [string, string][] = [
    ["Sessions", String(data.sessions)],
    [
      "Best score",
      data.bestScore !== null ? `${data.bestScore}/100` : "—",
    ],
    ["Best streak", String(data.bestStreak)],
    [
      "Range",
      data.rangeLowMidi !== null && data.rangeHighMidi !== null
        ? `${midiToName(data.rangeLowMidi)}–${midiToName(data.rangeHighMidi)}`
        : "—",
    ],
  ];
  return (
    <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="rounded-2xl border border-border bg-surface p-4 text-center"
        >
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
            {label}
          </dt>
          <dd className="mt-1 font-display text-xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
