import { AlertCircle, Archive } from "lucide-react";
import type { ReactElement, Ref } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Badge } from "#components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "#components/ui/empty";
import { Skeleton } from "#components/ui/skeleton";
import type { ImportCandidate } from "../../../../shared/types.js";
import { ConnectionImportCandidateList } from "./ConnectionImportCandidateList.js";
import { ConnectionImportHttpWarning } from "./ConnectionImportHttpWarning.js";
import { ConnectionImportPlaintextWarning } from "./ConnectionImportPlaintextWarning.js";
import { ConnectionImportScanButton } from "./ConnectionImportScanButton.js";
import type { ConnectionImportSectionModel } from "./connectionImportSectionModel.js";

interface ConnectionImportPanelProps {
  importAwsReadable: boolean;
  importHttpWarningCandidate?: ImportCandidate;
  importLoading: boolean;
  importPending: boolean;
  importPlaintextCandidate?: ImportCandidate;
  importRcloneReadable: boolean;
  model: ConnectionImportSectionModel;
  selectedCandidateId?: string;
  selectedCandidateRef?: Ref<HTMLButtonElement>;
  onLoadImports(): Promise<void>;
  onSelectCandidate(candidateId: string): void;
}

export function ConnectionImportPanel({
  importAwsReadable,
  importHttpWarningCandidate,
  importLoading,
  importPending,
  importPlaintextCandidate,
  importRcloneReadable,
  model,
  selectedCandidateId,
  selectedCandidateRef,
  onLoadImports,
  onSelectCandidate,
}: ConnectionImportPanelProps): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-label="Profile source availability" className="flex flex-wrap gap-1">
          <Badge variant={importAwsReadable ? "secondary" : "outline"}>
            AWS CLI {importAwsReadable ? "available" : "unavailable"}
          </Badge>
          <Badge variant={importRcloneReadable ? "secondary" : "outline"}>
            rclone {importRcloneReadable ? "available" : "unavailable"}
          </Badge>
        </div>
        <ConnectionImportScanButton scanButton={model.scanButton} onLoadImports={onLoadImports} />
      </div>

      {model.statusMessage && (
        <output aria-live="polite" className="text-muted-foreground">
          {model.statusMessage}
        </output>
      )}
      {importLoading && <ConnectionImportLoadingRows />}
      {model.errorMessage && <ConnectionImportErrorAlert message={model.errorMessage} />}
      {model.emptyMessage && (
        <Empty className="border py-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Archive aria-hidden="true" />
            </EmptyMedia>
            <output aria-live="polite">
              <EmptyTitle>{model.emptyMessage}</EmptyTitle>
            </output>
            <EmptyDescription>
              Add an S3 profile to AWS CLI or rclone, then scan again.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <ConnectionImportCandidateList
        disabled={importPending || importLoading}
        rows={model.candidateRows}
        selectedCandidateId={selectedCandidateId}
        selectedCandidateRef={selectedCandidateRef}
        onSelectCandidate={onSelectCandidate}
      />
      <ConnectionImportHttpWarning
        candidate={importHttpWarningCandidate}
        warning={model.httpWarning}
      />
      <ConnectionImportPlaintextWarning candidate={importPlaintextCandidate} />
    </div>
  );
}

function ConnectionImportLoadingRows(): ReactElement {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}

function ConnectionImportErrorAlert({ message }: { message: string }): ReactElement {
  const discoveryFailure = message.startsWith("Import discovery failed:");
  const detail = message.replace(/^Import (?:discovery )?failed:\s*/u, "");
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertTitle>{discoveryFailure ? "Couldn’t scan profiles" : "Import failed"}</AlertTitle>
      <AlertDescription>
        {detail}{" "}
        {discoveryFailure ? "Check the profile files, then retry." : "Retry the selected profile."}
      </AlertDescription>
    </Alert>
  );
}
