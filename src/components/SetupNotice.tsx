// Shown on auth pages when no Supabase project is connected yet.
// The rest of the site still works; only sign-in is blocked.
import { Settings2 } from "lucide-react";

export function SetupNotice() {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm"
    >
      <Settings2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden />
      <div>
        <p className="font-semibold text-foreground">Setup needed — add your Supabase keys</p>
        <p className="mt-1 text-muted">
          Optional sign-in is not ready yet — everything else works without an account. Create a free Supabase project, run the SQL in{" "}
          <code className="rounded bg-surface-2 px-1 py-0.5">supabase/migrations/</code>, and set{" "}
          <code className="rounded bg-surface-2 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="rounded bg-surface-2 px-1 py-0.5">
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
          </code>{" "}
          in Vercel. See the README for the steps.
        </p>
      </div>
    </div>
  );
}
