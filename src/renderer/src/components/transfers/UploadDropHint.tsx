/* oxlint-disable jsx-a11y/prefer-tag-over-role -- The stock Alert is also the single polite status surface; wrapping it in output would duplicate live-region semantics. */
import { Upload } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { useDraggingUpload } from "../../state/appUiStore.js";

export function UploadDropHint(): ReactElement | null {
  const visible = useDraggingUpload();

  if (!visible) {
    return null;
  }

  return (
    <Alert
      aria-atomic="true"
      aria-live="polite"
      className="pointer-events-none absolute top-3 left-1/2 z-30 w-fit -translate-x-1/2"
      role="status"
    >
      <Upload />
      <AlertDescription>Drop files or folders to upload</AlertDescription>
    </Alert>
  );
}
