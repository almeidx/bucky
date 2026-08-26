/* oxlint-disable jsx-a11y/prefer-tag-over-role -- Stock ItemGroup supplies the list role, so its composed Item rows require matching listitem roles. */
import { Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type FormEvent, type ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { cn } from "#lib/utils";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "#components/ui/field";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "#components/ui/item";
import { ScrollArea } from "#components/ui/scroll-area";
import { Spinner } from "#components/ui/spinner";
import { Textarea } from "#components/ui/textarea";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { isConfirmDeleteDisabled } from "./deleteDialogState.js";
import { typedConfirmationErrorMessage } from "./typedConfirmationValidation.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";
import { DialogErrorAlert } from "./DialogErrorAlert.js";

const TYPED_DELETE_CONFIRMATION_ERROR_ID = "typed-delete-confirmation-error";
const TYPED_DELETE_CONFIRMATION_DESCRIPTION_ID = "typed-delete-confirmation-description";

interface ConfirmDeleteDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-delete" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmDelete(): Promise<void>;
}

export function ConfirmDeleteDialog({
  dialog,
  setDialog,
  confirmDelete,
}: ConfirmDeleteDialogProps): ReactElement {
  const deleteDisabled = isConfirmDeleteDisabled(dialog);
  const confirmationError = typedConfirmationErrorMessage(dialog.typed, dialog.plan.typedValue);
  const confirmationMismatch = dialog.typed.length > 0 && Boolean(confirmationError);
  const { pending, run } = usePendingDialogAction(confirmDelete);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (dialog.error && !pending) {
      submitButtonRef.current?.focus({ preventScroll: true });
    }
  }, [dialog.error, pending]);

  function submitDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!deleteDisabled) {
      void run();
    }
  }

  return (
    <form aria-busy={pending || undefined} className="contents" onSubmit={submitDelete}>
      <AlertDialogHeader>
        <AlertDialogMedia>
          <Trash2 aria-hidden="true" />
        </AlertDialogMedia>
        <AlertDialogTitle>Delete</AlertDialogTitle>
        <AlertDialogDescription>{dialog.plan.message}</AlertDialogDescription>
      </AlertDialogHeader>
      <ScrollArea className="min-h-0" viewportClassName="pr-3">
        <div className="flex flex-col gap-4 pb-4">
          <DialogErrorAlert message={dialog.error} />
          <output
            aria-live="polite"
            className={cn("block", dialog.versioningStatus !== "checking" && "sr-only")}
          >
            {dialog.versioningStatus === "checking" ? (
              <Alert role="presentation">
                <Spinner aria-hidden="true" aria-label={undefined} role="presentation" />
                <AlertTitle>Checking bucket versioning…</AlertTitle>
                <AlertDescription>You can cancel while this check runs.</AlertDescription>
              </Alert>
            ) : dialog.versioningStatus === "unversioned" ? (
              "Bucket versioning check complete. Delete is available."
            ) : null}
          </output>
          {dialog.plan.versioningWarning && (
            <Alert variant="destructive">
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>Versioning warning</AlertTitle>
              <AlertDescription>{dialog.plan.versioningWarning}</AlertDescription>
            </Alert>
          )}
          <DescriptionList
            className="[&_td]:pl-2"
            emphasis="value"
            items={[
              {
                label: "Bucket",
                value: <span className="min-w-0 break-all">{dialog.source.bucket}</span>,
              },
              { label: "Objects", value: formatCount(dialog.plan.objectCount) },
              {
                label: "Recursive prefixes",
                value: formatCount(dialog.plan.prefixCount),
              },
              ...(dialog.plan.prefixCount > 0
                ? [
                    {
                      label: "Discovery",
                      value: "Prefix contents are discovered during execution.",
                    },
                  ]
                : []),
            ]}
            presentation="table"
          />
          <DeletePreview dialog={dialog} />
          {dialog.plan.level === "typed" && (
            <FieldGroup>
              <Field data-disabled={pending || undefined} data-invalid={confirmationMismatch}>
                <FieldLabel htmlFor="typed-delete-confirmation">Confirmation</FieldLabel>
                <Textarea
                  aria-describedby={`${TYPED_DELETE_CONFIRMATION_DESCRIPTION_ID}${
                    confirmationMismatch ? ` ${TYPED_DELETE_CONFIRMATION_ERROR_ID}` : ""
                  }`}
                  aria-invalid={confirmationMismatch}
                  autoComplete="off"
                  className="max-h-24 min-h-16 break-all"
                  disabled={pending}
                  id="typed-delete-confirmation"
                  required
                  spellCheck={false}
                  value={dialog.typed}
                  onChange={(event) =>
                    setDialog((current) =>
                      current.kind === "confirm-delete" && current.attemptId === dialog.attemptId
                        ? { ...current, error: undefined, typed: event.currentTarget.value }
                        : current,
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <FieldDescription id={TYPED_DELETE_CONFIRMATION_DESCRIPTION_ID}>
                  {dialog.plan.prefixCount > 1
                    ? "Type the bucket name shown above exactly to continue."
                    : "Type the exact prefix shown above to continue."}
                </FieldDescription>
                {confirmationMismatch && (
                  <FieldError id={TYPED_DELETE_CONFIRMATION_ERROR_ID}>
                    Confirmation does not match.
                  </FieldError>
                )}
              </Field>
            </FieldGroup>
          )}
        </div>
      </ScrollArea>
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel delete" disabled={pending} type="button">
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          ref={submitButtonRef}
          aria-label={
            pending
              ? "Queueing delete"
              : dialog.error
                ? "Retry delete"
                : dialog.versioningStatus === "checking"
                  ? "Checking bucket versioning"
                  : "Confirm delete"
          }
          disabled={deleteDisabled || pending}
          type="submit"
          variant="destructive"
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : dialog.versioningStatus !== "checking" ? (
            <Trash2 data-icon="inline-start" />
          ) : null}
          {pending
            ? "Queueing…"
            : dialog.error
              ? "Retry delete"
              : dialog.versioningStatus === "checking"
                ? "Checking…"
                : "Delete"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}

function DeletePreview({
  dialog,
}: {
  dialog: Extract<DialogState, { kind: "confirm-delete" }>;
}): ReactElement {
  return (
    <ItemGroup aria-label="Captured items">
      {dialog.plan.preview.map((item, index) => (
        <Item key={`${index}:${item.type}:${item.key}`} role="listitem" size="xs">
          <ItemContent className="min-w-0">
            <ItemTitle>{item.type}</ItemTitle>
            <ItemDescription className="line-clamp-none min-w-0 break-all">
              {item.key}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
      {dialog.plan.remainingCount > 0 && (
        <Item role="listitem" size="xs">
          <ItemContent>
            <ItemTitle>{formatCount(dialog.plan.remainingCount)} more</ItemTitle>
          </ItemContent>
        </Item>
      )}
    </ItemGroup>
  );
}
