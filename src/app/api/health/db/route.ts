import { NextResponse, connection } from "next/server";
import { neonHealth } from "@/lib/neonHealth";

// Standby-database health: status enum only — never host, error
// detail, or any data. "not-configured" until DATABASE_URL is set.

export async function GET() {
  await connection(); // per-request, never prerendered/cached
  return NextResponse.json({ neon: await neonHealth() });
}
