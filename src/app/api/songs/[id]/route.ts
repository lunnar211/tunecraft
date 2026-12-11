// /api/songs/[id] — one saved song, owner only.
// PATCH: rename, favourite, or make public. Body may contain
// title, isFavorite, isPublic.
// DELETE: delete the row and best-effort delete the stored audio
// file. Returns { ok: true }.
// 404 when the song is not theirs (or does not exist).
import { rowToSong } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ id: string }> };

/** The signed-in user's id, or null. */
async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

function notFound(): Response {
  return Response.json(
    { error: "not_found", message: "That song was not found." },
    { status: 404 },
  );
}

function unauthorized(): Response {
  return Response.json(
    { error: "auth", message: "Please sign in." },
    { status: 401 },
  );
}

export async function PATCH(req: Request, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createClient();
  const userId = await signedInUserId();
  if (!supabase || !userId) return unauthorized();

  let body: unknown;
  try {
    body = (await req.json()) as unknown;
  } catch {
    return Response.json(
      { error: "invalid", message: "Please send a valid JSON body." },
      { status: 400 },
    );
  }
  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "invalid", message: "Please send something to change." },
      { status: 400 },
    );
  }
  const record = body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (record.title !== undefined) {
    if (typeof record.title !== "string" || !record.title.trim()) {
      return Response.json(
        { error: "invalid", message: "Title must be a non-empty string." },
        { status: 400 },
      );
    }
    if (record.title.trim().length > 200) {
      return Response.json(
        { error: "invalid", message: "Title must be 200 characters or less." },
        { status: 400 },
      );
    }
    updates.title = record.title.trim();
  }
  if (record.isFavorite !== undefined) {
    if (typeof record.isFavorite !== "boolean") {
      return Response.json(
        { error: "invalid", message: "isFavorite must be true or false." },
        { status: 400 },
      );
    }
    updates.is_favorite = record.isFavorite;
  }
  if (record.isPublic !== undefined) {
    if (typeof record.isPublic !== "boolean") {
      return Response.json(
        { error: "invalid", message: "isPublic must be true or false." },
        { status: 400 },
      );
    }
    updates.is_public = record.isPublic;
  }
  if (Object.keys(updates).length === 0) {
    return Response.json(
      {
        error: "invalid",
        message: "Nothing to change. Send title, isFavorite or isPublic.",
      },
      { status: 400 },
    );
  }

  const { data: row, error: loadError } = await supabase
    .from("songs")
    .select("*")
    .eq("id", id)
    .eq("owner_id", userId)
    .single();
  if (loadError || !row) return notFound();

  const { data: updated, error: updateError } = await supabase
    .from("songs")
    .update(updates)
    .eq("id", id)
    .eq("owner_id", userId)
    .select()
    .single();
  if (updateError || !updated) {
    console.error("Song update failed:", updateError?.message);
    return Response.json(
      { error: "db", message: "Could not update that song." },
      { status: 500 },
    );
  }
  return Response.json(rowToSong(updated));
}

export async function DELETE(_req: Request, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createClient();
  const userId = await signedInUserId();
  if (!supabase || !userId) return unauthorized();

  const { data: row, error: loadError } = await supabase
    .from("songs")
    .select("*")
    .eq("id", id)
    .eq("owner_id", userId)
    .single();
  if (loadError || !row) return notFound();

  const { error: deleteError } = await supabase
    .from("songs")
    .delete()
    .eq("id", id)
    .eq("owner_id", userId);
  if (deleteError) {
    console.error("Song delete failed:", deleteError.message);
    return Response.json(
      { error: "db", message: "Could not delete that song." },
      { status: 500 },
    );
  }

  // Best effort: remove the stored audio file too. A failure here
  // does not undo the delete.
  try {
    await supabase.storage.from("songs").remove([`${userId}/${id}.mp3`]);
  } catch {
    // Ignore — the row is already gone.
  }
  return Response.json({ ok: true });
}
