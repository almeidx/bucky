import { AlertTriangle, Loader2 } from "lucide-react";
import type { ReactElement } from "react";
import { useStartupError } from "../../state/appUiStore.js";
import { AppButton } from "../ui/AppButton.js";

interface BootScreenProps {
  onRetry(): void;
}

export function BootScreen({ onRetry }: BootScreenProps): ReactElement {
  const startupError = useStartupError();

  return (
    <main className="boot">
      {startupError ? (
        <div className="boot-panel" role="alert">
          <AlertTriangle />
          <strong>Startup failed.</strong>
          <p>{startupError}</p>
          <AppButton onClick={onRetry}>Retry</AppButton>
        </div>
      ) : (
        <Loader2 className="spin" aria-label="Loading Bucky" />
      )}
    </main>
  );
}
