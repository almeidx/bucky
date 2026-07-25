import { Link } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Alert, AlertDescription } from "#components/ui/alert";
import { formatCount } from "../../../../shared/model.js";
import type { PresignResult } from "../../../../shared/types.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "../ui/input-group.js";

interface PresignDialogResultProps {
  result?: PresignResult;
  copyPresignedUrl(url: string): void;
}

export function PresignDialogResult({
  result,
  copyPresignedUrl,
}: PresignDialogResultProps): ReactElement {
  const [announcementRevision, setAnnouncementRevision] = useState(0);

  useEffect(() => {
    if (result) {
      setAnnouncementRevision((revision) => revision + 1);
    }
  }, [result]);

  return (
    <>
      <output
        aria-atomic="true"
        aria-label="Presigned URL status"
        aria-live="polite"
        className="sr-only"
      >
        {announcementRevision > 0 && (
          <span key={announcementRevision}>Presigned URL generated.</span>
        )}
      </output>
      {result && (
        <>
          <DescriptionList
            items={[
              {
                label: "Effective expiry",
                value: `${formatCount(result.expiresInSeconds)} seconds`,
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
            <Alert key={warning} variant="destructive">
              <AlertDescription>{warning}</AlertDescription>
            </Alert>
          ))}
        </>
      )}
    </>
  );
}
