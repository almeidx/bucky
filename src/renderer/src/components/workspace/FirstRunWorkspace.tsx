import { Archive, Cloud, Info, Plus } from "lucide-react";
import { type ReactElement, useLayoutEffect, useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#components/ui/empty";

export interface FirstRunWorkspaceProps {
  importAvailable: boolean;
  status: string;
  onCreateConnection(): void;
  onImportConnections(): void | Promise<void>;
}

export function FirstRunWorkspace({
  importAvailable,
  status,
  onCreateConnection,
  onImportConnections,
}: FirstRunWorkspaceProps): ReactElement {
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const statusNotice = firstRunStatusNotice(status);

  useLayoutEffect(() => {
    if (document.activeElement === document.body) {
      createButtonRef.current?.focus();
    }
  }, []);

  return (
    <section
      aria-describedby="first-run-description"
      aria-labelledby="first-run-title"
      className="flex h-full min-h-0"
      data-slot="first-run-workspace"
    >
      <Empty className="min-h-0 px-6 py-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Cloud aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1 id="first-run-title">Connect your first storage account</h1>
          </EmptyTitle>
          <EmptyDescription id="first-run-description">
            Create an S3-compatible connection or import settings from AWS CLI or rclone. Your
            buckets and objects will appear here.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-md">
          {statusNotice && (
            <Alert>
              <Info aria-hidden="true" />
              <AlertTitle>Connection notice</AlertTitle>
              <AlertDescription>{statusNotice}</AlertDescription>
            </Alert>
          )}
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              className="w-full sm:w-auto"
              onClick={onCreateConnection}
              ref={createButtonRef}
              size="lg"
              type="button"
            >
              <Plus data-icon="inline-start" />
              Create connection
            </Button>
            <Button
              className="w-full sm:w-auto"
              disabled={!importAvailable}
              onClick={() => void onImportConnections()}
              size="lg"
              type="button"
              variant="outline"
            >
              <Archive data-icon="inline-start" />
              Import connections
            </Button>
          </div>
          {!importAvailable && (
            <p className="text-muted-foreground" role="note">
              Import becomes available when readable AWS CLI or rclone profiles are detected.
            </p>
          )}
        </EmptyContent>
      </Empty>
    </section>
  );
}

function firstRunStatusNotice(status: string): string | undefined {
  return status === "Choose a connection." || status === "No prefix loaded." ? undefined : status;
}
