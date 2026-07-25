import { type ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../ui/input-group.js";
import type { DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadDestinationControlsProps {
  disabled?: boolean;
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
  disabled = false,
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
          <InputGroup>
            <InputGroupInput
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
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label="Choose download destination"
                disabled={disabled}
                onClick={() => void chooseDestination()}
                type="button"
              >
                Browse
              </InputGroupButton>
              {model.showSaveAsFileButton && (
                <InputGroupButton
                  aria-label="Choose exact download file"
                  disabled={disabled}
                  onClick={() => void chooseFileDestination()}
                  type="button"
                >
                  Save as file
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
          {model.exactFilePathMessage && (
            <FieldDescription>{model.exactFilePathMessage}</FieldDescription>
          )}
        </Field>
      )}
    </form.Field>
  );
}
