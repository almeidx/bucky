import { Upload } from "lucide-react";
import type { ReactElement } from "react";

interface UploadDropHintProps {
  visible: boolean;
}

export function UploadDropHint({ visible }: UploadDropHintProps): ReactElement | null {
  if (!visible) {
    return null;
  }
  return (
    <output className="upload-drop-hint">
      <Upload aria-hidden="true" />
      <span>Drop files or folders to upload</span>
    </output>
  );
}
