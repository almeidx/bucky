import { useEffect, useRef, type ReactElement } from "react";
import { Toaster } from "#components/ui/sonner";
import { TooltipProvider } from "#components/ui/tooltip";
import { useAppController } from "./app/controller/useAppController.js";
import { AppInteractionEffects } from "./app/effects/AppInteractionEffects.js";
import { AppShell } from "./components/app/AppShell.js";
import { BootScreen } from "./components/chrome/BootScreen.js";
import { DownloadAttemptAnnouncer } from "./components/transfers/DownloadAttemptAnnouncer.js";
import { useThemeMode } from "./state/themeModeStore.js";

export default function App(): ReactElement {
  const controller = useAppController();
  const themeMode = useThemeMode();
  const recoveryFocusPendingRef = useRef(false);

  useEffect(() => {
    if (controller.kind !== "ready" || !recoveryFocusPendingRef.current) {
      return;
    }
    recoveryFocusPendingRef.current = false;
    focusRecoveredShell();
  }, [controller.kind]);

  const content =
    controller.kind === "boot" ? (
      <BootScreen
        isRetrying={controller.isRetrying}
        onRetry={() => {
          recoveryFocusPendingRef.current = true;
          controller.onRetry();
        }}
      />
    ) : (
      <AppShell {...controller.shellProps} />
    );

  return (
    <TooltipProvider>
      <AppInteractionEffects {...controller.interactionEffects} />
      <DownloadAttemptAnnouncer />
      {content}
      <Toaster theme={themeMode} />
    </TooltipProvider>
  );
}

function focusRecoveredShell(): void {
  const target =
    document.querySelector<HTMLInputElement>('[aria-label="Path or S3 URI"]') ??
    document.querySelector<HTMLButtonElement>('[aria-label="New connection"]');
  target?.focus();
}
