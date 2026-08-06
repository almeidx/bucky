import type { ReactElement } from "react";
import type { DialogStateUpdater, MetadataDialogState } from "../../state/dialogStore.js";
import { FieldGroup } from "../ui/field.js";
import { MetadataRewriteTextFields } from "./MetadataRewriteTextFields.js";
import { MetadataRewriteUserMetadataField } from "./MetadataRewriteUserMetadataField.js";
import type {
  MetadataRewriteFormApi,
  MetadataRewriteFormValues,
} from "./useMetadataRewriteForm.js";

interface MetadataRewriteFieldsProps {
  dialog: MetadataDialogState;
  form: MetadataRewriteFormApi;
  setDialog(value: DialogStateUpdater): void;
  userMetadataWarnings: readonly string[];
}

export function MetadataRewriteFields({
  dialog,
  form,
  setDialog,
  userMetadataWarnings,
}: MetadataRewriteFieldsProps): ReactElement {
  function updateField<K extends keyof MetadataRewriteFormValues>(
    name: K,
    value: MetadataRewriteFormValues[K],
  ): void {
    setDialog((current) =>
      current.kind === "metadata" && current.key === dialog.key
        ? { ...current, [name]: value, error: undefined }
        : current,
    );
  }

  return (
    <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <MetadataRewriteTextFields form={form} updateField={updateField} />
      <MetadataRewriteUserMetadataField
        form={form}
        updateUserMetadata={(value) => updateField("userMetadata", value)}
        warnings={userMetadataWarnings}
      />
    </FieldGroup>
  );
}
