// GET /api/songs — the signed-in user's songs, newest first.
// Signed-in DB mode only: guests (or an unconfigured Supabase)
// get an empty list — guest songs live in the browser's
// localStorage, not on the server.
import { connection } from "next/server";
import { rowToSong } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  // This list depends on who is signed in (cookies), so it must
  // never be prerendered: at build time Supabase is not
  // configured, and a static build would serve an empty list
  // forever. connection() waits for a real request first.
  await connection();
  const supabase = await createClient();
  if (!supabase) return Response.json({ songs: [] });

  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }
  if (!userId) return Response.json({ songs: [] });

  const { data, error } = await supabase
    .from("songs")
    .select("*")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Songs list failed:", error.message);
    return Response.json(
      { error: "db", message: "Could not load your songs." },
      { status: 500 },
    );
  }
  const rows = Array.isArray(data) ? data : [];
  return Response.json({ songs: rows.map((row) => rowToSong(row)) });
}
