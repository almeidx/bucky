import { Archive, Info } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "../ui/field.js";

interface ConnectionImportSectionProps {
  importAvailable: boolean;
  importUnavailableMessage: string;
  onLoadImports(): Promise<void>;
}

export function ConnectionImportSection({
  importAvailable,
  importUnavailableMessage,
  onLoadImports,
}: ConnectionImportSectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>Import</FieldLegend>
      <FieldDescription>
        Review masked AWS CLI and rclone profiles before importing one.
      </FieldDescription>
      <FieldGroup className="gap-2.5">
        <Button
          aria-label="Import connections"
          className="w-fit"
          disabled={!importAvailable}
          id="connection-import-launcher"
          onClick={() => void onLoadImports()}
          type="button"
          variant="secondary"
        >
          <Archive aria-hidden="true" data-icon="inline-start" />
          {importAvailable ? "Import connections" : "Import unavailable"}
        </Button>
        {!importAvailable && (
          <Alert>
            <Info aria-hidden="true" />
            <AlertDescription>{importUnavailableMessage}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>
    </FieldSet>
  );
}
