"use client";

// Turns on optional Umami analytics + GlitchTip error tracking
// when their env vars are set in Vercel (see src/lib/observability.ts).
// With no env vars this renders nothing and does nothing.
import { useEffect } from "react";
import {
  analyticsEnabled,
  errorTrackingEnabled,
  loadAnalytics,
  reportError,
} from "@/lib/observability";

export default function Observability() {
  useEffect(() => {
    if (analyticsEnabled) loadAnalytics();
    if (!errorTrackingEnabled) return;

    const onError = (event: ErrorEvent) => {
      // Ignore resource-load errors (img/script 404s): they have
      // no Error object and would flood the free event quota.
      if (event.error) reportError(event.error, "window");
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      reportError(event.reason, "unhandled-rejection");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
