"use client";

// Watches /api/version. If the website has deployed a newer
// version since this tab/app session loaded, show a small
// "New features available" bar; tapping it reloads so the
// Android app and browser always get the latest TuneCraft
// without reinstalling.
import { useEffect, useRef, useState } from "react";

async function fetchVersion(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: unknown };
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  }
}

export default function UpdateChecker() {
  const [updateReady, setUpdateReady] = useState(false);
  const loadedVersion = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const version = await fetchVersion();
      if (cancelled || !version || version === "dev") return;
      if (loadedVersion.current === null) {
        loadedVersion.current = version;
      } else if (version !== loadedVersion.current) {
        setUpdateReady(true);
      }
    };
    void check();
    const timer = setInterval(() => void check(), 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!updateReady) return null;
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-gradient-brand px-4 py-3 text-sm font-semibold text-white shadow-lg sm:bottom-6"
    >
      ✨ New TuneCraft features are ready — tap to update
    </button>
  );
}
