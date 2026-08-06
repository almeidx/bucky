import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { DialogClose } from "#components/ui/dialog";

export function DialogFormCancelButton({ disabled = false }: { disabled?: boolean }): ReactElement {
  return (
    <DialogClose
      disabled={disabled}
      render={<Button disabled={disabled} type="button" variant="outline" />}
    >
      Cancel
    </DialogClose>
  );
}
