import type { ReactElement, ReactNode } from "react";
import { Button } from "#components/ui/button";
import { DialogClose } from "#components/ui/dialog";

export function DialogFormCancelButton({
  children = "Cancel",
  disabled = false,
}: {
  children?: ReactNode;
  disabled?: boolean;
}): ReactElement {
  return (
    <DialogClose
      disabled={disabled}
      render={<Button disabled={disabled} type="button" variant="outline" />}
    >
      {children}
    </DialogClose>
  );
}
