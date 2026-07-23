import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import type { DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadDestinationControlsProps {
  form: DownloadDialogFormApi;
  model: Pick<
    DownloadDialogModel,
    "destinationPlaceholder" | "exactFilePathMessage" | "showSaveAsFileButton"
  >;
  chooseDestination(): void | Promise<void>;
  chooseFileDestination(): void | Promise<void>;
  onDestinationChange(destination: string): void;
}

export function DownloadDestinationControls({
  form,
  model,
  chooseDestination,
  chooseFileDestination,
  onDestinationChange,
}: DownloadDestinationControlsProps): ReactElement {
  return (
    <form.Field name="destination">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="download-destination">Download destination</FieldLabel>
          <div className="download-path-row">
            <Input
              aria-label="Download destination"
              id="download-destination"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const destination = event.currentTarget.value;
                field.handleChange(destination);
                onDestinationChange(destination);
              }}
              placeholder={model.destinationPlaceholder}
            />
            <Button
              aria-label="Choose download destination"
              onClick={() => void chooseDestination()}
              type="button"
              variant="outline"
            >
              Browse
            </Button>
            {model.showSaveAsFileButton && (
              <Button
                aria-label="Choose exact download file"
                onClick={() => void chooseFileDestination()}
                type="button"
                variant="outline"
              >
                Save as file
              </Button>
            )}
          </div>
          {model.exactFilePathMessage && (
            <FieldDescription>{model.exactFilePathMessage}</FieldDescription>
          )}
        </Field>
      )}
    </form.Field>
  );
}
