import { X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { AppButton } from "../ui/AppButton.js";
import { dialogAccessibleName } from "./dialogAccessibleName.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { useEscapeHotkey } from "../../hooks/shortcuts/useEscapeHotkey.js";

interface DialogFrameProps {
  children: ReactNode;
  dialog: ActiveDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function DialogFrame({ children, dialog, setDialog }: DialogFrameProps): ReactElement {
  useEscapeHotkey({ onEscape: () => setDialog({ kind: "none" }) });

  const dialogLabel = dialogAccessibleName(dialog);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setDialog({ kind: "none" });
        }
      }}
      role="presentation"
    >
      <dialog
        aria-label={`${dialogLabel} dialog`}
        aria-modal="true"
        className={dialog.kind === "connection" ? "modal connection-modal" : "modal"}
        open
      >
        <AppButton
          aria-label="Close dialog"
          className="modal-close"
          onClick={() => setDialog({ kind: "none" })}
        >
          <X />
        </AppButton>
        {children}
      </dialog>
    </div>
  );
}
