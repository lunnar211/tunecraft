// Recommendations from the user's own history on this device:
// favourite genres, instruments, moods and languages are counted
// from session songs (favourites count double) and saved ideas.
// No fake user data — with no history we return popular starter
// ideas and label them as such.
import { GENRES, INSTRUMENTS, MOODS, type ExplorePreset } from "@/lib/catalog";
import type { Song } from "@/lib/ai/types";
import type { SavedIdea } from "@/lib/savedIdeas";

export type TasteProfile = {
  genres: string[];
  instruments: string[];
  moods: string[];
  languages: string[];
  hasHistory: boolean;
};

function topCounts(
  counts: Map<string, number>,
  limit: number,
): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name]) => name);
}

export function tasteProfile(
  songs: Song[],
  ideas: SavedIdea[],
): TasteProfile {
  const genreCounts = new Map<string, number>();
  const instrumentCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const languageCounts = new Map<string, number>();

  for (const song of songs) {
    const weight = song.isFavorite ? 2 : 1;
    for (const tag of song.styleTags) {
      if ((GENRES as readonly string[]).includes(tag)) {
        genreCounts.set(tag, (genreCounts.get(tag) ?? 0) + weight);
      }
      if ((INSTRUMENTS as readonly string[]).includes(tag)) {
        instrumentCounts.set(tag, (instrumentCounts.get(tag) ?? 0) + weight);
      }
    }
    if (song.mood) {
      moodCounts.set(song.mood, (moodCounts.get(song.mood) ?? 0) + weight);
    }
    if (song.language) {
      languageCounts.set(
        song.language,
        (languageCounts.get(song.language) ?? 0) + weight,
      );
    }
  }
  // Saved ideas hint at taste too: match catalog words in the text.
  for (const idea of ideas) {
    const text = idea.text.toLowerCase();
    for (const genre of GENRES) {
      if (text.includes(genre.toLowerCase())) {
        genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
      }
    }
    for (const instrument of INSTRUMENTS) {
      if (text.includes(instrument.toLowerCase())) {
        instrumentCounts.set(
          instrument,
          (instrumentCounts.get(instrument) ?? 0) + 1,
        );
      }
    }
    for (const mood of MOODS) {
      if (text.includes(mood.toLowerCase())) {
        moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
      }
    }
  }

  return {
    genres: topCounts(genreCounts, 3),
    instruments: topCounts(instrumentCounts, 4),
    moods: topCounts(moodCounts, 2),
    languages: topCounts(languageCounts, 2),
    hasHistory: songs.length > 0 || ideas.length > 0,
  };
}

const IDEA_TEMPLATES = [
  (genre: string, mood: string) =>
    `A ${mood.toLowerCase()} ${genre.toLowerCase()} song about coming home after a long journey`,
  (genre: string, mood: string) =>
    `A ${mood.toLowerCase()} ${genre.toLowerCase()} song for a festival night with friends`,
  (genre: string, mood: string) =>
    `A ${mood.toLowerCase()} ${genre.toLowerCase()} love song under the evening sky`,
  (genre: string, mood: string) =>
    `A ${mood.toLowerCase()} ${genre.toLowerCase()} song about dreams and new beginnings`,
];

/** Personalised idea cards, or starter ideas when there is no history. */
export function recommendedIdeas(
  profile: TasteProfile,
): { personalised: boolean; ideas: ExplorePreset[] } {
  if (!profile.hasHistory || profile.genres.length === 0) {
    return { personalised: false, ideas: STARTER_IDEAS };
  }
  const mood = profile.moods[0] ?? "Happy";
  const language = profile.languages[0] ?? "Nepali";
  const ideas = profile.genres.slice(0, 3).map((genre, index) => ({
    id: `for-you-${index}`,
    title: `${genre} for you`,
    description: `Based on your ${genre} songs${
      profile.instruments.length
        ? ` with ${profile.instruments.slice(0, 2).join(" and ")}`
        : ""
    }.`,
    idea: IDEA_TEMPLATES[index % IDEA_TEMPLATES.length](genre, mood),
    genres: [genre],
    instruments: profile.instruments.slice(0, 3),
    mood,
    language,
    voice: "female",
    durationSeconds: 90,
  }));
  // One "try something new" card mixing their taste with a
  // neighbouring style, clearly part of the same honest list.
  const fresh = GENRES.find((genre) => !profile.genres.includes(genre));
  if (fresh) {
    ideas.push({
      id: "for-you-fresh",
      title: `Try ${fresh}`,
      description: "Something new, with instruments you already love.",
      idea: `A ${fresh.toLowerCase()} song with a fresh sound and a catchy chorus`,
      genres: [fresh],
      instruments: profile.instruments.slice(0, 3),
      mood,
      language,
      voice: "female",
      durationSeconds: 90,
    });
  }
  return { personalised: true, ideas };
}

export const STARTER_IDEAS: ExplorePreset[] = [
  {
    id: "starter-wedding",
    title: "Nepali Wedding Dance",
    description: "Festive folk with madal and panche baja.",
    idea: "A joyful Nepali wedding song, everyone dancing together",
    genres: ["Nepali Folk", "Wedding"],
    instruments: ["Madal", "Panche Baja", "Bansuri"],
    mood: "Festive",
    language: "Nepali",
    voice: "duet",
    durationSeconds: 120,
  },
  {
    id: "starter-lokpop",
    title: "Lok Pop Feelings",
    description: "Modern Nepali pop about missing home.",
    idea: "A catchy lok pop song about missing home and family",
    genres: ["Lok Pop", "Pop"],
    instruments: ["Acoustic Guitar", "Madal", "Keyboard"],
    mood: "Nostalgic",
    language: "Nepali",
    voice: "male",
    durationSeconds: 90,
  },
  {
    id: "starter-kids",
    title: "Kids Sing-Along",
    description: "Bright and simple, for small singers.",
    idea: "A happy kids song about animals and colours",
    genres: ["Kids Song"],
    instruments: ["Ukulele", "Keyboard", "Cajon"],
    mood: "Playful",
    language: "English",
    voice: "female",
    durationSeconds: 60,
  },
  {
    id: "starter-lofi",
    title: "Lo-Fi Evening",
    description: "Calm beats to relax and study.",
    idea: "Chill lo-fi beats for a quiet evening",
    genres: ["Lo-Fi"],
    instruments: ["Piano", "Drums", "Bass Guitar"],
    mood: "Calm",
    language: "English",
    voice: "female",
    durationSeconds: 120,
  },
];
