// Learn — free music lessons in simple English, with working
// tools: playable piano, metronome, chord finder, scale
// explorer, beat maker, instrument tuner and ear training.
// All lesson text is original.
import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Piano } from "@/components/learn/Piano";
import { ChordAndScale, ChordProgressionPlayer, Metronome } from "@/components/learn/MusicTools";
import { BeatMaker, EarTraining, Tuner } from "@/components/learn/BeatTunerEar";

export const metadata: Metadata = {
  title: "Learn Music Free — TuneCraft",
  description:
    "Free music lessons in simple English: notes, scales, chords, rhythm, Nepali instruments, lyric writing — with a playable piano, metronome, beat maker, tuner and ear training game.",
};

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
        {children}
      </div>
    </section>
  );
}

const CONTENTS = [
  ["piano", "Playable piano"],
  ["notes", "Notes & octaves"],
  ["chords-scales", "Chords & scales"],
  ["rhythm", "Rhythm & tempo"],
  ["beat-maker", "Beat maker"],
  ["tuner", "Instrument tuner"],
  ["ear-training", "Ear training game"],
  ["structure", "Song structure"],
  ["instruments", "Nepali instruments"],
  ["lyrics", "Writing lyrics"],
  ["how-ai", "How AI songs work"],
] as const;

export default function LearnPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Learn music, free
        </h1>
        <p className="mt-2 leading-relaxed text-muted">
          Simple lessons for beginners and musicians — and real tools you
          can play right here: piano, metronome, beat maker, tuner and an
          ear training game. No sign-in, no payment. Want to improve
          your singing voice? Train with the{" "}
          <Link
            href="/coach"
            className="font-semibold text-violet-accent underline underline-offset-2"
          >
            Voice Coach + AI Instructor
          </Link>
          .
        </p>
        <nav aria-label="Lessons on this page" className="mt-4 flex flex-wrap gap-2">
          {CONTENTS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 hover:border-violet-accent/60"
            >
              {label}
            </a>
          ))}
        </nav>

        <Section id="piano" title="Playable piano">
          <p>
            This is a real two-octave piano in your browser. Play a melody,
            try the Sa Re Ga Ma Pa Dha Ni Sa scale, or find the notes of a
            song you love.
          </p>
          <Piano />
        </Section>

        <Section id="notes" title="Notes & octaves — the musical alphabet">
          <p>
            Music uses only <strong className="text-foreground">12 notes</strong>,
            repeating again and again: C, C#, D, D#, E, F, F#, G, G#, A, A#,
            B. The white piano keys are the letter notes; the black keys
            are the sharps (#). After B, the next note is C again — but
            higher. That distance is called an{" "}
            <strong className="text-foreground">octave</strong>: the same
            note, double the speed of vibration.
          </p>
          <p>
            In Nepali and Indian music the same idea is{" "}
            <strong className="text-foreground">
              Sa Re Ga Ma Pa Dha Ni Sa
            </strong>{" "}
            — seven main notes (saptak) inside one octave. Sa is the home
            note. If Sa is C, then Re is D, Ga is E, Ma is F, Pa is G, Dha
            is A and Ni is B. Try it on the piano above: C D E F G A B C.
          </p>
          <p>
            A note&apos;s height is its <em>pitch</em>. We measure pitch in
            hertz (Hz) — vibrations per second. The A above middle C is
            440 Hz, the world tuning standard. The tuner below uses this
            to tell you if your instrument is in tune.
          </p>
        </Section>

        <Section id="chords-scales" title="Chords & scales finder">
          <p>
            A <strong className="text-foreground">scale</strong> is a family
            of notes that sound good together — the palette of a song. The{" "}
            <strong className="text-foreground">major scale</strong> sounds
            bright and happy; the{" "}
            <strong className="text-foreground">minor scale</strong> sounds
            sad or serious. Most folk and pop melodies use the major scale
            or the five-note pentatonic scale, which is why pentatonic
            notes almost never sound wrong.
          </p>
          <p>
            A <strong className="text-foreground">chord</strong> is three or
            more notes played together. A major chord (root + 4 + 7 steps)
            feels happy; a minor chord (root + 3 + 7) feels sad. Songs
            move between a few chords — for example C – G – Am – F is the
            most famous pop progression in the world. Dohori and Nepali
            folk songs often live happily on just two or three chords.
          </p>
          <ChordAndScale />
        </Section>

        <Section id="chord-progressions" title="Chord progression generator">
          <p>
            A <strong className="text-foreground">chord progression</strong>{" "}
            is the road a song travels: a few chords in a loop. Pick a key
            and a style, press play, and sing or play your own melody over
            it. Roman numerals like I, V and vi show each chord&apos;s job
            in the key, so the same pattern works in every key.
          </p>
          <ChordProgressionPlayer />
        </Section>

        <Section id="rhythm" title="Rhythm, beats & tempo">
          <p>
            <strong className="text-foreground">Tempo</strong> is the speed
            of a song, measured in BPM — beats per minute. 60 BPM is one
            beat every second, like a clock. A slow bhajan might be 70
            BPM; a wedding dance song 120 BPM; EDM 128 BPM.
          </p>
          <p>
            Beats group into <strong className="text-foreground">bars</strong>.
            Most pop and folk songs use 4/4 — four beats in a bar, with
            the first beat strongest: <em>ONE</em> two three four. A waltz
            uses 3/4: <em>ONE</em> two three. The madal in dohori often
            plays a lively 6/8 sway. Practice keeping steady time with
            the metronome — steady rhythm is the secret of every good
            musician.
          </p>
          <Metronome />
        </Section>

        <Section id="beat-maker" title="Beat maker — build your own drum groove">
          <p>
            Producers build beats step by step, exactly like this. The
            kick is the deep thump, the snare is the crack, the hi-hat is
            the ticking, and the clap is hands together. Load a preset,
            press play, then change squares to make it yours.
          </p>
          <BeatMaker />
        </Section>

        <Section id="tuner" title="Instrument tuner">
          <p>
            An out-of-tune instrument makes even a great song sound wrong.
            Choose your instrument, tap a string to hear the correct note,
            or use your microphone: play one string and the needle shows
            if you are flat (too low), sharp (too high) or in tune.
          </p>
          <Tuner />
        </Section>

        <Section id="ear-training" title="Ear training game">
          <EarTraining />
        </Section>

        <Section id="structure" title="Song structure — verse, chorus, bridge">
          <p>
            Most songs are built from a few repeating parts:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">Intro</strong> — a short
              opening that sets the mood, often just instruments.
            </li>
            <li>
              <strong className="text-foreground">Verse</strong> — the story
              part. The music repeats, the words change each time.
            </li>
            <li>
              <strong className="text-foreground">Chorus</strong> — the main
              hook everyone remembers and sings. Same words and melody
              every time; usually the loudest, happiest part.
            </li>
            <li>
              <strong className="text-foreground">Bridge</strong> — a
              different part near the end that adds surprise before the
              final chorus.
            </li>
            <li>
              <strong className="text-foreground">Outro</strong> — the
              ending, often the chorus fading away.
            </li>
          </ul>
          <p>
            A common shape is: Intro – Verse – Chorus – Verse – Chorus –
            Bridge – Chorus. When you write lyrics in TuneCraft, marking
            [Verse] and [Chorus] helps the AI sing your song with this
            shape.
          </p>
        </Section>

        <Section id="instruments" title="Nepali instruments guide">
          <ul className="space-y-2.5">
            <li>
              <strong className="text-foreground">Madal</strong> — the heart
              of Nepali folk rhythm. A hand drum played with both hands;
              its rolling patterns drive dohori and lok geet.
            </li>
            <li>
              <strong className="text-foreground">Sarangi</strong> — a
              four-string bowed instrument, the voice of Gandharba
              musicians. Its crying, singing tone carries old stories.
            </li>
            <li>
              <strong className="text-foreground">Bansuri</strong> — the
              bamboo flute. Soft, breathy and peaceful; beautiful for
              morning and devotional songs.
            </li>
            <li>
              <strong className="text-foreground">Harmonium</strong> — a
              hand-pumped reed keyboard, the backbone of bhajan and
              ghazal singing.
            </li>
            <li>
              <strong className="text-foreground">Panche Baja</strong> — the
              five-instrument wedding band of the hills: jhyali (cymbals),
              dholaki, nagara, shehnai and narsingha. When panche baja
              plays, everyone knows a wedding procession is coming.
            </li>
            <li>
              <strong className="text-foreground">Tabla &amp; dholak</strong>{" "}
              — hand drums from the classical and folk traditions, giving
              songs their groove and swing.
            </li>
            <li>
              <strong className="text-foreground">Tungna</strong> — a
              Himalayan lute with a warm, round sound, loved in mountain
              folk songs.
            </li>
          </ul>
          <p>
            In TuneCraft&apos;s Create page you can pick these instruments
            as chips, and the AI will build your song around them.
          </p>
        </Section>

        <Section id="lyrics" title="How to write lyrics">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Start with one true feeling or one small scene — a wedding
              morning, rain on a tin roof, mother&apos;s hands. Small and
              true beats big and vague.
            </li>
            <li>
              Write the chorus first: one short line people can sing after
              hearing it once. Repeat it.
            </li>
            <li>
              Keep lines a similar length so they fit the melody. Count
              the beats out loud.
            </li>
            <li>
              Rhyme the ends of lines, but do not force it — a honest line
              without rhyme is better than a silly line with rhyme.
            </li>
            <li>
              Use the five senses: what do you see, hear, smell, touch,
              taste in this moment?
            </li>
            <li>
              Mark the parts: [Verse], [Chorus], [Bridge]. Then paste the
              lyrics into Create and let the AI sing them.
            </li>
          </ul>
          <p>
            The Lyrics page can help you draft and improve words with AI —
            then make them your own.
          </p>
        </Section>

        <Section id="how-ai" title="How AI song generation works">
          <p>
            TuneCraft&apos;s song engine is ACE-Step, an open music model.
            It learned from a huge library of songs how melodies, voices
            and instruments fit together. When you describe a song —
            &ldquo;Nepali folk wedding song, madal and bansuri, happy,
            female voice&rdquo; — the model turns your words and lyrics
            into a plan, then &ldquo;paints&rdquo; the audio step by step,
            like a diffusion image model paints a picture, until a full
            song appears.
          </p>
          <p>
            Because the free engines run on shared computers, generation
            can take a little time, and when they are busy your song
            waits in line and starts automatically. Songs are
            unlimited. The AI
            is a tool, not a replacement for musicians: your idea, your
            lyrics and your taste decide whether the song is good. Learn
            the basics above and your prompts — and your songs — get
            better fast.
          </p>
        </Section>
      </div>
    </AppShell>
  );
}
