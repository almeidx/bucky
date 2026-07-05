import { type ReactElement } from "react";
import { Checkbox } from "../ui/checkbox.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadPreferenceControlsProps {
  form: DownloadDialogFormApi;
  showRememberDefault: boolean;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadPreferenceControls({
  form,
  showRememberDefault,
  onAlwaysAskChange,
  onRememberDefaultChange,
}: DownloadPreferenceControlsProps): ReactElement {
  return (
    <>
      {showRememberDefault && (
        <form.Field name="rememberDefault">
          {(field) => (
            <label htmlFor="remember-default-download-directory">
              <Checkbox
                aria-label="Remember as default download directory"
                checked={field.state.value}
                id="remember-default-download-directory"
                name={field.name}
                onBlur={field.handleBlur}
                onCheckedChange={(rememberDefault) => {
                  field.handleChange(rememberDefault);
                  onRememberDefaultChange(rememberDefault);
                }}
              />
              Remember as default download directory
            </label>
          )}
        </form.Field>
      )}
      <form.Field name="alwaysAsk">
        {(field) => (
          <label htmlFor="always-ask-download-destination">
            <Checkbox
              aria-label="Always ask for download destination"
              checked={field.state.value}
              id="always-ask-download-destination"
              name={field.name}
              onBlur={field.handleBlur}
              onCheckedChange={(alwaysAsk) => {
                field.handleChange(alwaysAsk);
                onAlwaysAskChange(alwaysAsk);
              }}
            />
            Always ask before downloads
          </label>
        )}
      </form.Field>
    </>
  );
}
