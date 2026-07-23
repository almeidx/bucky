import { Link } from "lucide-react";
import { type ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { formatCount } from "../../../../shared/model.js";
import type { PresignResult } from "../../../../shared/types.js";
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
      <Button
        aria-label="Copy presigned URL"
        onClick={() => copyPresignedUrl(result.url)}
        type="button"
        variant="outline"
      >
        <Link data-icon="inline-start" />
        Copy URL
      </Button>
      {result.warnings.map((warning) => (
        <Alert key={warning} variant="destructive">
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      ))}
    </>
  );
}
