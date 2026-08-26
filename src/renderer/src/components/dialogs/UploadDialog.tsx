/* oxlint-disable jsx-a11y/prefer-tag-over-role -- Stock Item renders a composable div, so list children supply the matching listitem role. */
import { useForm, useStore } from "@tanstack/react-form";
import { File, Folder, TriangleAlert, Upload } from "lucide-react";
import { type ReactElement, useEffect, useRef } from "react";
import type { LocalUploadEntry, UploadRequest } from "../../../../shared/types.js";
import { formatS3UriForDisplay, pluralize } from "../../formatters.js";
import {
  normalizedRemoteUploadPrefix,
  remoteUploadKeyForLocalPath,
  uploadDestinationCollisions,
  type UploadDestinationCollision,
} from "../transfers/uploadPathHelpers.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "../ui/field.js";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";

const UPLOAD_REVIEW_ITEM_LIMIT = 6;
const UPLOAD_COLLISION_GROUP_LIMIT = 3;
const UPLOAD_COLLISION_SOURCE_LIMIT = 3;

export function UploadDialog({
  bucket,
  conflictPolicy,
  entries,
  error,
  prefix,
  confirmUpload,
  onConflictPolicyChange,
}: {
  bucket: string;
  conflictPolicy: UploadRequest["conflictPolicy"];
  entries: LocalUploadEntry[];
  error?: string;
  prefix: string;
  confirmUpload(): void | Promise<void>;
  onConflictPolicyChange(policy: UploadRequest["conflictPolicy"]): void;
}): ReactElement {
  const form = useUploadDialogForm({ conflictPolicy, confirmUpload });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const formRef = useRef<HTMLFormElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const wasSubmittingRef = useRef(false);
  const collisions = uploadDestinationCollisions(entries, prefix);
  const hasCollisions = collisions.length > 0;
  const isConflictPolicyDisabled = isSubmitting || hasCollisions;
  const destination = formatS3UriForDisplay(bucket, normalizedRemoteUploadPrefix(prefix));

  useEffect(() => {
    if (isSubmitting) {
      wasSubmittingRef.current = true;
      formRef.current
        ?.closest<HTMLElement>("[data-slot='dialog-content']")
        ?.focus({ preventScroll: true });
      return;
    }
    if (wasSubmittingRef.current) {
      wasSubmittingRef.current = false;
      submitButtonRef.current?.focus({ preventScroll: true });
    }
  }, [isSubmitting]);

  return (
    <form
      ref={formRef}
      aria-busy={isSubmitting}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting || hasCollisions) {
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={error}>
        <DialogHeader>
          <DialogTitle>Upload</DialogTitle>
          <DialogDescription className="break-all">
            Review {pluralize(entries.length, "local item")} ({uploadEntryTypeSummary(entries)}) for
            upload to {destination}.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <UploadReviewList bucket={bucket} entries={entries} prefix={prefix} />
        {hasCollisions ? (
          <UploadDestinationCollisionAlert bucket={bucket} collisions={collisions} />
        ) : null}
        <FieldGroup>
          <form.Field name="conflictPolicy">
            {(field) => (
              <Field data-disabled={isConflictPolicyDisabled || undefined}>
                <FieldLabel htmlFor="upload-remote-conflict-policy">
                  Remote conflict policy
                </FieldLabel>
                <NativeSelect
                  aria-describedby="upload-remote-conflict-policy-description"
                  aria-label="Remote conflict policy"
                  disabled={isConflictPolicyDisabled}
                  id="upload-remote-conflict-policy"
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    const policy = event.currentTarget.value as UploadRequest["conflictPolicy"];
                    field.handleChange(policy);
                    onConflictPolicyChange(policy);
                  }}
                >
                  <NativeSelectOption value="overwrite">
                    Overwrite remote objects
                  </NativeSelectOption>
                  <NativeSelectOption value="skip">Skip remote objects</NativeSelectOption>
                  <NativeSelectOption value="cancel">Cancel conflicting uploads</NativeSelectOption>
                </NativeSelect>
                <FieldDescription id="upload-remote-conflict-policy-description">
                  {conflictPolicyDescription(field.state.value)}
                </FieldDescription>
              </Field>
            )}
          </form.Field>
        </FieldGroup>
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={isSubmitting} />
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button
              ref={submitButtonRef}
              aria-label={isSubmitting ? "Starting upload" : "Start upload"}
              disabled={!canSubmit || isSubmitting || hasCollisions}
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Upload data-icon="inline-start" />
              )}
              {isSubmitting ? "Starting" : "Start"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFormFooter>
    </form>
  );
}

function UploadReviewList({
  bucket,
  entries,
  prefix,
}: {
  bucket: string;
  entries: LocalUploadEntry[];
  prefix: string;
}): ReactElement {
  const visibleEntries = entries.slice(0, UPLOAD_REVIEW_ITEM_LIMIT);
  const omittedCount = entries.length - visibleEntries.length;
  return (
    <div className="flex flex-col gap-2">
      <ItemGroup aria-label="Items to upload">
        {visibleEntries.map((entry, index) => {
          const destinationKey = remoteUploadKeyForLocalPath(prefix, entry);
          const EntryIcon = entry.kind === "directory" ? Folder : File;
          return (
            <Item key={`${index}:${entry.kind}:${entry.path}`} role="listitem" size="xs">
              <ItemMedia variant="icon">
                <EntryIcon />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="line-clamp-none break-all">{entry.path}</ItemTitle>
                <ItemDescription className="line-clamp-none break-all">
                  {entry.kind === "directory" ? "Folder" : "File"}
                  {destinationKey
                    ? ` → ${formatS3UriForDisplay(bucket, destinationKey)}`
                    : " → No usable destination"}
                </ItemDescription>
              </ItemContent>
            </Item>
          );
        })}
      </ItemGroup>
      {omittedCount > 0 ? <p>{pluralize(omittedCount, "additional item")} not shown.</p> : null}
    </div>
  );
}

function UploadDestinationCollisionAlert({
  bucket,
  collisions,
}: {
  bucket: string;
  collisions: UploadDestinationCollision[];
}): ReactElement {
  const visibleCollisions = collisions.slice(0, UPLOAD_COLLISION_GROUP_LIMIT);
  const omittedCollisionCount = collisions.length - visibleCollisions.length;
  return (
    <Alert aria-label="Duplicate upload destinations" variant="destructive">
      <TriangleAlert />
      <AlertTitle>Duplicate destinations</AlertTitle>
      <AlertDescription className="min-w-0">
        <p>Cancel this review, then select only one local root for each destination.</p>
        <ul className="flex list-disc flex-col gap-2 pl-4">
          {visibleCollisions.map((collision) => {
            const visibleSources = collision.entries.slice(0, UPLOAD_COLLISION_SOURCE_LIMIT);
            const omittedSourceCount = collision.entries.length - visibleSources.length;
            return (
              <li className="min-w-0" key={collision.destinationKey}>
                <span className="break-all">
                  {formatS3UriForDisplay(bucket, collision.destinationKey)}
                </span>
                <ul className="flex list-disc flex-col pl-4">
                  {visibleSources.map((entry, index) => (
                    <li className="break-all" key={`${index}:${entry.kind}:${entry.path}`}>
                      {entry.kind === "directory" ? "Folder" : "File"}: {entry.path}
                    </li>
                  ))}
                  {omittedSourceCount > 0 ? (
                    <li>{pluralize(omittedSourceCount, "additional source")} not shown.</li>
                  ) : null}
                </ul>
              </li>
            );
          })}
        </ul>
        {omittedCollisionCount > 0 ? (
          <p>{pluralize(omittedCollisionCount, "additional collision")} not shown.</p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

function uploadEntryTypeSummary(entries: LocalUploadEntry[]): string {
  const fileCount = entries.filter((entry) => entry.kind === "file").length;
  const directoryCount = entries.length - fileCount;
  return [
    ...(fileCount > 0 ? [pluralize(fileCount, "file")] : []),
    ...(directoryCount > 0 ? [pluralize(directoryCount, "folder")] : []),
  ].join(" and ");
}

function conflictPolicyDescription(policy: UploadRequest["conflictPolicy"]): string {
  switch (policy) {
    case "overwrite":
      return "Existing remote files with the same key are replaced.";
    case "skip":
      return "Existing remote files are left unchanged; non-conflicting files continue.";
    case "cancel":
      return "Each conflicting file is canceled; other files continue.";
  }
}

export interface UploadDialogFormValues {
  conflictPolicy: UploadRequest["conflictPolicy"];
}

interface UseUploadDialogFormOptions {
  conflictPolicy: UploadRequest["conflictPolicy"];
  confirmUpload(): void | Promise<void>;
}

function useUploadDialogForm({ conflictPolicy, confirmUpload }: UseUploadDialogFormOptions) {
  const form = useForm({
    defaultValues: uploadDialogFormValues(conflictPolicy),
    onSubmit: async () => {
      await confirmUpload();
    },
  });

  useEffect(() => {
    if (form.state.values.conflictPolicy !== conflictPolicy) {
      form.setFieldValue("conflictPolicy", conflictPolicy);
    }
  }, [conflictPolicy, form]);

  return form;
}

function uploadDialogFormValues(
  conflictPolicy: UploadRequest["conflictPolicy"],
): UploadDialogFormValues {
  return { conflictPolicy };
}
