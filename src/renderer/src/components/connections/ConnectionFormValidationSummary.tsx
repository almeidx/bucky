import { CircleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertAction, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import type { ConnectionFormSubmitErrors } from "./connectionFormSubmitValidation.js";

interface ConnectionFormValidationSummaryProps {
  submitErrors?: ConnectionFormSubmitErrors;
  onReview(): void;
}

export function ConnectionFormValidationSummary({
  submitErrors,
  onReview,
}: ConnectionFormValidationSummaryProps): ReactElement | null {
  if (!submitErrors) {
    return null;
  }

  const fieldCount = Object.keys(submitErrors.fields).length;
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The stock shadcn Alert renders a div.
    <Alert aria-label="Connection validation summary" role="status" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>
        Fix {fieldCount} highlighted {fieldCount === 1 ? "field" : "fields"} before saving.
      </AlertTitle>
      <AlertAction>
        <Button
          aria-label="Review first invalid field"
          onClick={onReview}
          size="xs"
          type="button"
          variant="outline"
        >
          Review
        </Button>
      </AlertAction>
    </Alert>
  );
}
