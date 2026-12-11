// Browser-side Supabase client (@supabase/ssr).
// Returns null when Supabase is not configured, so pages can
// show a "setup needed" message instead of crashing.
"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./config";

let client: SupabaseClient | null | undefined;

export function createClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (client === undefined) {
    client = createBrowserClient(supabaseUrl(), supabasePublishableKey());
  }
  return client;
}
