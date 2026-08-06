import type { ComponentProps, ReactElement } from "react";
import { DialogFooter } from "#components/ui/dialog";
import { Separator } from "#components/ui/separator";

export function DialogFormFooter(props: ComponentProps<typeof DialogFooter>): ReactElement {
  return (
    <div className="grid gap-4">
      <Separator />
      <DialogFooter {...props} />
    </div>
  );
}
