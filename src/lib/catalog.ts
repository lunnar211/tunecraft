// Shared music catalog — instruments, genres, moods, languages
// and Explore presets. Pure data, safe to import from client and
// server code. The names here are what users pick; they are sent
// to the music provider inside the caption, so keep them plain
// and descriptive.

export const INSTRUMENTS = [
  "Madal",
  "Sarangi",
  "Bansuri",
  "Harmonium",
  "Tabla",
  "Dholak",
  "Panche Baja",
  "Tungna",
  "Acoustic Guitar",
  "Electric Guitar",
  "Piano",
  "Keyboard",
  "Violin",
  "Flute",
  "Saxophone",
  "Trumpet",
  "Drums",
  "Bass Guitar",
  "Synth",
  "Strings",
  "Choir",
  "Harmonica",
  "Ukulele",
  "Sitar",
  "Veena",
  "Erhu",
  "Koto",
  "Cajon",
  "Conga",
] as const;

export const GENRES = [
  "Nepali Folk",
  "Dohori",
  "Lok Pop",
  "Bollywood",
  "Pop",
  "Rock",
  "Hip-Hop",
  "EDM",
  "Lo-Fi",
  "Jazz",
  "Blues",
  "Classical",
  "Country",
  "Reggae",
  "R&B",
  "Metal",
  "Devotional/Bhajan",
  "Wedding",
  "Kids Song",
  "Cinematic",
] as const;

export const MOODS = [
  "Happy",
  "Festive",
  "Romantic",
  "Calm",
  "Hopeful",
  "Sad",
  "Energetic",
  "Dreamy",
  "Peaceful",
  "Powerful",
  "Nostalgic",
  "Playful",
] as const;

export type LanguageOption = { name: string; code: string };

export const LANGUAGES: LanguageOption[] = [
  { name: "Nepali", code: "ne" },
  { name: "Hindi", code: "hi" },
  { name: "English", code: "en" },
  { name: "Maithili", code: "mai" },
  { name: "Bhojpuri", code: "bho" },
  { name: "Newari", code: "new" },
  { name: "Tamang", code: "tamang" },
  { name: "Rai", code: "rai" },
  { name: "Limbu", code: "limbu" },
  { name: "Bengali", code: "bn" },
  { name: "Assamese", code: "as" },
  { name: "Punjabi", code: "pa" },
  { name: "Urdu", code: "ur" },
  { name: "Tamil", code: "ta" },
  { name: "Telugu", code: "te" },
  { name: "Malayalam", code: "ml" },
  { name: "Kannada", code: "kn" },
  { name: "Marathi", code: "mr" },
  { name: "Gujarati", code: "gu" },
  { name: "Sinhala", code: "si" },
  { name: "Pashto", code: "ps" },
  { name: "Persian", code: "fa" },
  { name: "Arabic", code: "ar" },
  { name: "Spanish", code: "es" },
  { name: "French", code: "fr" },
  { name: "German", code: "de" },
  { name: "Italian", code: "it" },
  { name: "Portuguese", code: "pt" },
  { name: "Russian", code: "ru" },
  { name: "Turkish", code: "tr" },
  { name: "Japanese", code: "ja" },
  { name: "Korean", code: "ko" },
  { name: "Chinese", code: "zh" },
  { name: "Indonesian", code: "id" },
  { name: "Thai", code: "th" },
  { name: "Vietnamese", code: "vi" },
];

/** Provider vocal-language code for a display name (or passthrough). */
export function languageCode(language: string): string {
  const trimmed = language.trim();
  const match = LANGUAGES.find(
    (option) => option.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (match) return match.code;
  // Already a short code, or an unknown language: pass it through
  // lowercased so the provider still gets a sensible hint.
  return trimmed.toLowerCase();
}

export const DURATIONS = [30, 60, 90, 120, 180] as const;

export const VOICES = [
  { value: "female", label: "Female voice" },
  { value: "male", label: "Male voice" },
  { value: "duet", label: "Duet (female + male)" },
  { value: "choir", label: "Choir / group" },
] as const;

/** A ready-made song idea with its full preset, for Explore. */
export type ExplorePreset = {
  id: string;
  title: string;
  description: string;
  idea: string;
  genres: string[];
  instruments: string[];
  mood: string;
  language: string;
  voice: string;
  durationSeconds: number;
};

export const EXPLORE_PRESETS: ExplorePreset[] = [
  {
    id: "nepali-folk-wedding",
    title: "Nepali Folk Wedding",
    description: "Joyful village wedding song with madal and panche baja — made for dancing.",
    idea: "A joyful Nepali wedding song, the whole village dancing as the bride and groom arrive",
    genres: ["Nepali Folk", "Wedding"],
    instruments: ["Madal", "Panche Baja", "Bansuri"],
    mood: "Festive",
    language: "Nepali",
    voice: "duet",
    durationSeconds: 120,
  },
  {
    id: "dohori-love",
    title: "Dohori Love Duet",
    description: "A playful call-and-response love song in the dohori tradition.",
    idea: "A sweet dohori duet where a boy and girl tease each other in song by the river",
    genres: ["Dohori", "Nepali Folk"],
    instruments: ["Madal", "Sarangi", "Bansuri"],
    mood: "Romantic",
    language: "Nepali",
    voice: "duet",
    durationSeconds: 120,
  },
  {
    id: "himalayan-sunrise",
    title: "Himalayan Sunrise",
    description: "Calm morning song about light touching the snow peaks.",
    idea: "A peaceful song about sunrise over the Himalayas and a new beginning",
    genres: ["Nepali Folk"],
    instruments: ["Bansuri", "Tungna", "Acoustic Guitar"],
    mood: "Peaceful",
    language: "Nepali",
    voice: "female",
    durationSeconds: 90,
  },
  {
    id: "lofi-study",
    title: "Lo-Fi Study Beats",
    description: "Soft, dusty beats to study and relax with. Instrumental friendly.",
    idea: "Chill lo-fi hip-hop beat for studying late at night, rain on the window",
    genres: ["Lo-Fi", "Hip-Hop"],
    instruments: ["Piano", "Drums", "Bass Guitar"],
    mood: "Calm",
    language: "English",
    voice: "female",
    durationSeconds: 120,
  },
  {
    id: "kids-counting",
    title: "Kids Counting Song",
    description: "A bright, simple counting song small children can sing along to.",
    idea: "A happy counting song for small kids, one to ten with animals clapping",
    genres: ["Kids Song"],
    instruments: ["Keyboard", "Ukulele", "Cajon"],
    mood: "Playful",
    language: "English",
    voice: "female",
    durationSeconds: 60,
  },
  {
    id: "devotional-morning",
    title: "Devotional Morning Bhajan",
    description: "Gentle bhajan with harmonium and tabla for a peaceful morning.",
    idea: "A gentle morning bhajan of gratitude, temple bells and soft light",
    genres: ["Devotional/Bhajan"],
    instruments: ["Harmonium", "Tabla", "Bansuri"],
    mood: "Peaceful",
    language: "Hindi",
    voice: "choir",
    durationSeconds: 180,
  },
  {
    id: "edm-party",
    title: "EDM Party Anthem",
    description: "Big synth drops and festival energy for the dance floor.",
    idea: "A high-energy EDM festival anthem about dancing until the sun comes up",
    genres: ["EDM", "Pop"],
    instruments: ["Synth", "Drums", "Bass Guitar"],
    mood: "Energetic",
    language: "English",
    voice: "male",
    durationSeconds: 90,
  },
  {
    id: "jazz-cafe",
    title: "Jazz Café Evening",
    description: "Smooth saxophone and piano, like a small café at night.",
    idea: "A smooth late-night jazz song in a small café, city lights outside",
    genres: ["Jazz"],
    instruments: ["Saxophone", "Piano", "Bass Guitar", "Drums"],
    mood: "Dreamy",
    language: "English",
    voice: "female",
    durationSeconds: 120,
  },
  {
    id: "cinematic-trailer",
    title: "Cinematic Trailer",
    description: "Epic strings and drums for a hero's journey.",
    idea: "An epic cinematic song about a hero crossing mountains to save their home",
    genres: ["Cinematic", "Classical"],
    instruments: ["Strings", "Drums", "Choir", "Trumpet"],
    mood: "Powerful",
    language: "English",
    voice: "choir",
    durationSeconds: 90,
  },
  {
    id: "bollywood-romance",
    title: "Bollywood Romance",
    description: "A sweeping romantic melody with sitar and strings.",
    idea: "A romantic Bollywood-style love song under monsoon rain",
    genres: ["Bollywood"],
    instruments: ["Sitar", "Tabla", "Strings", "Flute"],
    mood: "Romantic",
    language: "Hindi",
    voice: "duet",
    durationSeconds: 120,
  },
  {
    id: "lok-pop-hit",
    title: "Lok Pop Hit",
    description: "Modern Nepali pop with folk roots — radio-ready and catchy.",
    idea: "A catchy Nepali lok pop song about missing home while working abroad",
    genres: ["Lok Pop", "Pop"],
    instruments: ["Madal", "Acoustic Guitar", "Keyboard", "Bansuri"],
    mood: "Nostalgic",
    language: "Nepali",
    voice: "male",
    durationSeconds: 120,
  },
  {
    id: "rock-road",
    title: "Rock Road Trip",
    description: "Driving guitars for the open highway.",
    idea: "A driving rock song about leaving the city and chasing the horizon",
    genres: ["Rock"],
    instruments: ["Electric Guitar", "Drums", "Bass Guitar"],
    mood: "Energetic",
    language: "English",
    voice: "male",
    durationSeconds: 90,
  },
];

/** Build a /create URL that prefills the form from a preset or idea. */
export function createUrlForPreset(preset: {
  idea: string;
  genres?: string[];
  instruments?: string[];
  mood?: string;
  language?: string;
  voice?: string;
  durationSeconds?: number;
}): string {
  const params = new URLSearchParams();
  params.set("idea", preset.idea);
  if (preset.genres?.length) params.set("genres", preset.genres.join(","));
  if (preset.instruments?.length)
    params.set("instruments", preset.instruments.join(","));
  if (preset.mood) params.set("mood", preset.mood);
  if (preset.language) params.set("language", preset.language);
  if (preset.voice) params.set("voice", preset.voice);
  if (preset.durationSeconds)
    params.set("duration", String(preset.durationSeconds));
  return `/create?${params.toString()}`;
}
