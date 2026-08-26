import type { ReactElement } from "react";
import { useDownloadAttempt } from "../../state/requestLifecycleStore.js";
import { downloadAttemptStatus } from "./downloadAttemptLifecycle.js";

export function DownloadAttemptAnnouncer(): ReactElement {
  const attempt = useDownloadAttempt();

  return (
    <output aria-atomic="true" aria-label="Download status" aria-live="polite" className="sr-only">
      {attempt && (
        <span key={`${attempt.requestId}:${attempt.phase}`}>
          {downloadAttemptStatus(attempt.phase)}
        </span>
      )}
    </output>
  );
}
