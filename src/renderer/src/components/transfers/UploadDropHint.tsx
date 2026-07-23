import { Upload } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";

interface UploadDropHintProps {
  visible: boolean;
}

export function UploadDropHint({ visible }: UploadDropHintProps): ReactElement | null {
  if (!visible) {
    return null;
  }

  return (
    <output
      aria-live="polite"
      className="pointer-events-none absolute top-3 left-1/2 z-30 w-fit -translate-x-1/2"
    >
      <Alert>
        <Upload data-icon="inline-start" />
        <AlertDescription>Drop files or folders to upload</AlertDescription>
      </Alert>
    </output>
  );
}
