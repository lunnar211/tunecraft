// "Install app" hint: shows a real install button when the
// browser offers beforeinstallprompt (Android/Chrome), and
// simple instructions otherwise (iPhone: Share → Add to Home
// Screen). Never crashes where unsupported; hides itself when
// already running as an installed app.
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function subscribeStandalone(onChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function InstallApp() {
  const [promptEvent, setPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);
  const standalone = useSyncExternalStore(
    subscribeStandalone,
    isStandalone,
    () => false,
  );
  const installed = standalone || justInstalled;

  useEffect(() => {
    if (standalone) return;
    function onPrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setJustInstalled(true);
      setPromptEvent(null);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [standalone]);

  if (installed) {
    return (
      <p role="status" className="text-sm text-muted">
        TuneCraft is installed as an app on this device. 
      </p>
    );
  }

  return (
    <div>
      {promptEvent ? (
        <button
          type="button"
          onClick={() => {
            void promptEvent.prompt();
            void promptEvent.userChoice.then(() => setPromptEvent(null));
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-3 text-sm font-semibold text-white transition-opacity duration-200 hover:opacity-90"
        >
          <Download className="h-4 w-4" aria-hidden />
          Install TuneCraft app
        </button>
      ) : (
        <p className="text-sm leading-relaxed text-muted">
          Install TuneCraft on your home screen for one-tap access: on{" "}
          <strong className="text-foreground">Android</strong>, open the
          browser menu (⋮) and tap &ldquo;Add to Home screen&rdquo; or
          &ldquo;Install app&rdquo;. On{" "}
          <strong className="text-foreground">iPhone</strong>, tap Share,
          then &ldquo;Add to Home Screen&rdquo;.
        </p>
      )}
    </div>
  );
}
