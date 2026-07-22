import type { ReactElement } from "react";
import { TooltipProvider } from "#components/ui/tooltip";
import { useAppController } from "./app/controller/useAppController.js";
import { AppShell } from "./components/app/AppShell.js";
import { BootScreen } from "./components/chrome/BootScreen.js";

export default function App(): ReactElement {
  const controller = useAppController();
  const content =
    controller.kind === "boot" ? (
      <BootScreen onRetry={controller.onRetry} />
    ) : (
      <AppShell {...controller.shellProps} />
    );

  return <TooltipProvider>{content}</TooltipProvider>;
}
