// OAuth + email-confirmation callback. Supabase sends the user
// back here with a `code`; we exchange it for a session and
// send them to /create. If Supabase is not configured, we send
// them back to sign-in instead of crashing.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  // Only allow same-site paths. A raw `next` could otherwise be
  // "@evil.com" or "//evil.com" and turn this into an open
  // redirect to another site.
  const rawNext = searchParams.get("next") ?? "/create";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\")
      ? rawNext
      : "/create";

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/auth/sign-in`);
}
