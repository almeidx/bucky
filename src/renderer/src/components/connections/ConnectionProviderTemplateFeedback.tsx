import type { ReactElement } from "react";
import { CheckCircle2Icon, InfoIcon } from "lucide-react";
import { getProviderTemplate } from "../../../../shared/providers.js";
import { cn } from "../../lib/utils.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

interface ConnectionProviderTemplateFeedbackProps {
  provider: ConnectionFormValues["provider"];
  updates?: ProviderTemplateFieldUpdates;
}

const TEMPLATE_FIELDS = [
  ["endpoint", "Endpoint URL"],
  ["region", "Region"],
  ["addressing", "Addressing style"],
] as const satisfies ReadonlyArray<readonly [keyof ProviderTemplateFieldUpdates, string]>;

export function ConnectionProviderTemplateFeedback({
  provider,
  updates,
}: ConnectionProviderTemplateFeedbackProps): ReactElement {
  const template = getProviderTemplate(provider);
  const updatedFields = updates
    ? TEMPLATE_FIELDS.filter(([field]) => updates[field] !== undefined).map(([, label]) => label)
    : [];
  const preservedFields = updates
    ? TEMPLATE_FIELDS.filter(([field]) => updates[field] === undefined).map(([, label]) => label)
    : [];
  const endpointPlaceholder = updates ? template.endpointHint.match(/<[^>]+>/u)?.[0] : undefined;
  const title = updates ? `${template.name} selected` : undefined;

  return (
    <output
      aria-atomic="true"
      aria-label="Template application feedback"
      aria-live="polite"
      className={cn("@xl/field-group:col-span-2", !updates && "sr-only")}
      id="connection-provider-template-feedback"
    >
      {updates && (
        <Alert role="none">
          {updatedFields.length > 0 ? <CheckCircle2Icon /> : <InfoIcon />}
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>
            {updatedFields.length > 0 && (
              <>Set {formatFieldList(updatedFields)} from this template. </>
            )}
            {preservedFields.length > 0 && <>Kept your {formatFieldList(preservedFields)}. </>}
            {endpointPlaceholder && updates.endpoint !== undefined && (
              <>Replace {endpointPlaceholder} in Endpoint URL before saving.</>
            )}
          </AlertDescription>
        </Alert>
      )}
    </output>
  );
}

function formatFieldList(fields: string[]): string {
  if (fields.length < 2) {
    return fields[0] ?? "";
  }
  if (fields.length === 2) {
    return fields.join(" and ");
  }
  return `${fields.slice(0, -1).join(", ")}, and ${fields.at(-1)}`;
}
