import type { ReactElement } from "react";
import { useAppController } from "./app/controller/useAppController.js";
import { AppShell } from "./components/app/AppShell.js";
import { BootScreen } from "./components/chrome/BootScreen.js";

export default function App(): ReactElement {
  const controller = useAppController();

  if (controller.kind === "boot") {
    return <BootScreen onRetry={controller.onRetry} />;
  }

  return <AppShell {...controller.shellProps} />;
}
