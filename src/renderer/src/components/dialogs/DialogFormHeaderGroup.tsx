import type { ReactElement, ReactNode } from "react";
import { DialogErrorAlert } from "./DialogErrorAlert.js";

export function DialogFormHeaderGroup({
  children,
  error,
}: {
  children: ReactNode;
  error?: string;
}): ReactElement {
  return (
    <div className="grid gap-4">
      {children}
      <DialogErrorAlert message={error} />
    </div>
  );
}
