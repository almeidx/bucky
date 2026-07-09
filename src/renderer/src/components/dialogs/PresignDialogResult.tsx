import { Link } from "lucide-react";
import { type ReactElement } from "react";
import { formatCount } from "../../../../shared/model.js";
import type { PresignResult } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
import { Textarea } from "../ui/textarea.js";

interface PresignDialogResultProps {
  result?: PresignResult;
  copyPresignedUrl(url: string): void;
}

export function PresignDialogResult({
  result,
  copyPresignedUrl,
}: PresignDialogResultProps): ReactElement | null {
  if (!result) {
    return null;
  }

  return (
    <>
      <dl className="result-summary">
        <dt>Effective expiry</dt>
        <dd>{formatCount(result.expiresInSeconds)} seconds</dd>
      </dl>
      <Textarea aria-label="Presigned URL" readOnly value={result.url} />
      <AppButton aria-label="Copy presigned URL" onClick={() => copyPresignedUrl(result.url)}>
        <Link />
        Copy URL
      </AppButton>
      {result.warnings.map((warning) => (
        <p className="danger" key={warning}>
          {warning}
        </p>
      ))}
    </>
  );
}
