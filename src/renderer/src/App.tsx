import type { ReactElement } from "react";
import { Toaster } from "#components/ui/sonner";
import { TooltipProvider } from "#components/ui/tooltip";
import { useAppController } from "./app/controller/useAppController.js";
import { AppShell } from "./components/app/AppShell.js";
import { BootScreen } from "./components/chrome/BootScreen.js";
import { useThemeMode } from "./state/themeModeStore.js";

export default function App(): ReactElement {
  const controller = useAppController();
  const themeMode = useThemeMode();
  const content =
    controller.kind === "boot" ? (
      <BootScreen onRetry={controller.onRetry} />
    ) : (
      <AppShell {...controller.shellProps} />
    );

  return (
    <TooltipProvider>
      {content}
      <Toaster theme={themeMode} />
    </TooltipProvider>
  );
}
