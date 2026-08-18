import type { ReactElement } from "react";
import { ConnectionImportSection } from "./ConnectionImportSection.js";
import type { ConnectionFormProps } from "./connectionFormTypes.js";

type ConnectionFormImportSlotProps = Pick<
  ConnectionFormProps,
  "connection" | "importAvailable" | "importUnavailableMessage" | "onLoadImports"
>;

export function ConnectionFormImportSlot({
  connection,
  importAvailable,
  importUnavailableMessage,
  onLoadImports,
}: ConnectionFormImportSlotProps): ReactElement | null {
  return connection ? null : (
    <ConnectionImportSection
      importAvailable={importAvailable}
      importUnavailableMessage={importUnavailableMessage}
      onLoadImports={onLoadImports}
    />
  );
}
