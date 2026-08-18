import { ReactElement, useLayoutEffect, useRef } from "react";
import { Check, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "#components/ui/button";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../dialogs/DialogFormFooter.js";

interface ConnectionFormActionsProps {
  canSubmit: boolean;
  connection?: ConnectionMetadata;
  hasUnsavedChanges: boolean;
  isSubmitting: boolean;
  testing: boolean;
  onRemove(connection: ConnectionMetadata): void;
  onTest(): Promise<void>;
}

export function ConnectionFormActions({
  canSubmit,
  connection,
  hasUnsavedChanges,
  isSubmitting,
  testing,
  onRemove,
  onTest,
}: ConnectionFormActionsProps): ReactElement {
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const testButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSaveFocusRef = useRef(isSubmitting);
  const restoreTestFocusRef = useRef(testing);
  const wasSubmittingRef = useRef(isSubmitting);
  const wasTestingRef = useRef(testing);

  useLayoutEffect(() => {
    const activeElement = document.activeElement;
    if (
      wasSubmittingRef.current &&
      !isSubmitting &&
      restoreSaveFocusRef.current &&
      (activeElement === document.body || activeElement === saveButtonRef.current)
    ) {
      saveButtonRef.current?.focus({ preventScroll: true });
    }
    if (!wasSubmittingRef.current && isSubmitting) {
      restoreSaveFocusRef.current =
        activeElement === document.body || activeElement === saveButtonRef.current;
    } else if (!isSubmitting) {
      restoreSaveFocusRef.current = false;
    }
    wasSubmittingRef.current = isSubmitting;

    if (
      wasTestingRef.current &&
      !testing &&
      restoreTestFocusRef.current &&
      (activeElement === document.body || activeElement === testButtonRef.current)
    ) {
      testButtonRef.current?.focus({ preventScroll: true });
    }
    if (!wasTestingRef.current && testing) {
      restoreTestFocusRef.current =
        activeElement === document.body || activeElement === testButtonRef.current;
    } else if (!testing) {
      restoreTestFocusRef.current = false;
    }
    wasTestingRef.current = testing;
  }, [isSubmitting, testing]);

  return (
    <DialogFormFooter className="flex-col sm:flex-row">
      <DialogFormCancelButton disabled={testing || isSubmitting}>
        {connection && hasUnsavedChanges ? "Discard edits" : "Cancel"}
      </DialogFormCancelButton>
      {connection && (
        <Button
          aria-label={testing ? "Testing connection" : "Test connection"}
          className="w-full sm:mr-auto sm:w-auto"
          disabled={testing || isSubmitting}
          onClick={(event) => {
            restoreTestFocusRef.current = document.activeElement === event.currentTarget;
            void onTest();
          }}
          ref={testButtonRef}
          type="button"
          variant="outline"
        >
          {testing ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <RefreshCw aria-hidden="true" data-icon="inline-start" />
          )}
          {testing ? "Testing connection" : "Test connection"}
        </Button>
      )}
      {connection && (
        <Button
          aria-label="Remove connection"
          disabled={testing || isSubmitting}
          onClick={() => onRemove(connection)}
          type="button"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Remove
        </Button>
      )}
      <Button
        ref={saveButtonRef}
        aria-label={isSubmitting ? "Saving connection" : "Save connection"}
        disabled={
          !canSubmit || testing || isSubmitting || (Boolean(connection) && !hasUnsavedChanges)
        }
        onClick={(event) => {
          restoreSaveFocusRef.current = document.activeElement === event.currentTarget;
        }}
        type="submit"
      >
        {isSubmitting ? (
          <Spinner aria-hidden="true" data-icon="inline-start" />
        ) : (
          <Check data-icon="inline-start" />
        )}
        {isSubmitting ? "Saving" : "Save"}
      </Button>
    </DialogFormFooter>
  );
}
