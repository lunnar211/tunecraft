// GET /api/version — current deployment id, used by the app/website
// update checker. When the website deploys a new version, open
// tabs and the Android app (which loads this live site) notice the
// change and offer a one-tap refresh, so new features appear
// without reinstalling anything.
import { connection } from "next/server";

export async function GET() {
  await connection();
  const version =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    "dev";
  return Response.json(
    { version },
    { headers: { "Cache-Control": "no-store" } },
  );
}
