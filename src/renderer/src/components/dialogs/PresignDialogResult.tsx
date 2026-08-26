import { Link } from "lucide-react";
import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Alert, AlertDescription } from "#components/ui/alert";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { PresignResult } from "../../../../shared/types.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "../ui/input-group.js";

interface PresignDialogResultProps {
  announcementKey?: number;
  result?: PresignResult;
  copyPresignedUrl(url: string): void;
}

export function PresignDialogResult({
  announcementKey,
  result,
  copyPresignedUrl,
}: PresignDialogResultProps): ReactElement {
  return (
    <>
      <output
        key={announcementKey}
        aria-atomic="true"
        aria-label="Presigned URL status"
        aria-live="polite"
        className="sr-only"
      >
        {result && <span>Presigned URL generated.</span>}
      </output>
      {result && (
        <>
          <DescriptionList
            items={[
              {
                label: "Effective expiry",
                value: formatEffectivePresignExpiry(result.expiresInSeconds),
              },
            ]}
          />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="presigned-url">Presigned URL</FieldLabel>
              <InputGroup>
                <InputGroupTextarea
                  aria-label="Presigned URL"
                  id="presigned-url"
                  readOnly
                  value={result.url}
                />
                <InputGroupAddon align="block-end">
                  <InputGroupButton
                    aria-label="Copy presigned URL"
                    onClick={() => copyPresignedUrl(result.url)}
                    type="button"
                  >
                    <Link data-icon="inline-start" />
                    Copy URL
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </FieldGroup>
          {result.warnings.map((warning) => (
            <Alert key={warning}>
              <AlertDescription>{warning}</AlertDescription>
            </Alert>
          ))}
        </>
      )}
    </>
  );
}

function formatEffectivePresignExpiry(seconds: number): string {
  const units = [
    { label: "day", seconds: 86_400 },
    { label: "hour", seconds: 3_600 },
    { label: "minute", seconds: 60 },
    { label: "second", seconds: 1 },
  ] as const;
  let remainder = seconds;
  const parts: string[] = [];
  for (const unit of units) {
    const count = Math.floor(remainder / unit.seconds);
    if (count > 0) {
      parts.push(`${formatCount(count)} ${unit.label}${count === 1 ? "" : "s"}`);
      remainder %= unit.seconds;
    }
  }
  const humanDuration = parts.length > 0 ? parts.join(", ") : "0 seconds";
  return `${humanDuration} (${formatCount(seconds)} seconds)`;
}
