import type { ComponentProps, ReactElement } from "react";
import { useObjectPageStatus } from "../../state/objectPageStore.js";
import {
  useRendererFirstRun,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import { FirstRunWorkspace } from "../workspace/FirstRunWorkspace.js";
import { Workspace } from "../workspace/Workspace.js";

type WorkspaceProps = ComponentProps<typeof Workspace>;

interface FirstRunActions {
  onCreateConnection(): void;
  onImportConnections(): void | Promise<void>;
}

export type AppWorkspaceProps = WorkspaceProps & {
  firstRunActions: FirstRunActions;
};

export function AppWorkspace({ firstRunActions, ...props }: AppWorkspaceProps): ReactElement {
  const firstRun = useRendererFirstRun();

  return firstRun ? <AppFirstRunWorkspace {...firstRunActions} /> : <Workspace {...props} />;
}

// Kept apart from `AppWorkspace` so the import and page-status subscriptions
// only exist while the first-run surface is on screen: subscribing to them in
// `AppWorkspace` would re-render the whole workspace on every page update.
function AppFirstRunWorkspace({
  onCreateConnection,
  onImportConnections,
}: FirstRunActions): ReactElement {
  const importAvailable = useRendererImportAvailable();
  const status = useObjectPageStatus();

  return (
    <FirstRunWorkspace
      importAvailable={importAvailable}
      status={status}
      onCreateConnection={onCreateConnection}
      onImportConnections={onImportConnections}
    />
  );
}
