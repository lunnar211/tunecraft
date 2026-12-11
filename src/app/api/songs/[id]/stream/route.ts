// GET /api/songs/[id]/stream — a playable URL for one saved song,
// owner only.
// If the audio was copied into the private "songs" bucket, returns
// a 1-hour signed URL for it. Otherwise returns the provider's
// audio URL. 404 { error: "not_ready" } when the song has no audio
// yet (or is not theirs).
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createClient();
  if (!supabase) {
    return Response.json(
      { error: "auth", message: "Please sign in." },
      { status: 401 },
    );
  }
  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }
  if (!userId) {
    return Response.json(
      { error: "auth", message: "Please sign in." },
      { status: 401 },
    );
  }

  const { data: row, error: loadError } = await supabase
    .from("songs")
    .select("audio_path, audio_url")
    .eq("id", id)
    .eq("owner_id", userId)
    .single();
  if (loadError || !row) {
    return Response.json(
      { error: "not_found", message: "That song was not found." },
      { status: 404 },
    );
  }

  const audioPath = row.audio_path as string | null;
  const audioUrl = row.audio_url as string | null;

  if (audioPath) {
    const { data: signed, error: signError } = await supabase.storage
      .from("songs")
      .createSignedUrl(audioPath, 3600);
    if (!signError && signed?.signedUrl) {
      return Response.json({ url: signed.signedUrl });
    }
    // Signed URL failed (e.g. file gone): fall through to the
    // provider URL if there is one.
    console.error(
      "Signed song URL failed:",
      signError?.message ?? "unknown error",
    );
  }
  if (audioUrl) return Response.json({ url: audioUrl });

  return Response.json(
    { error: "not_ready", message: "This song has no audio yet." },
    { status: 404 },
  );
}
