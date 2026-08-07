import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#components/ui/card";
import { Spinner } from "#components/ui/spinner";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect, useRef, type ReactElement } from "react";
import { useStartupError } from "../../state/appUiStore.js";

interface BootScreenProps {
  isRetrying: boolean;
  onRetry(): void;
}

export function BootScreen({ isRetrying, onRetry }: BootScreenProps): ReactElement {
  const startupError = useStartupError();
  const startupHeadingRef = useRef<HTMLHeadingElement>(null);
  const retryButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!startupError) {
      return;
    }
    (isRetrying ? startupHeadingRef : retryButtonRef).current?.focus();
  }, [isRetrying, startupError]);

  return (
    <main className="boot p-6">
      {startupError ? (
        <Card className="w-full max-w-[30rem]">
          <CardHeader>
            <CardTitle>
              <h1 ref={startupHeadingRef} tabIndex={-1}>
                Bucky couldn&apos;t start
              </h1>
            </CardTitle>
            <CardDescription>
              Bucky could not load your saved workspace, so the application shell stayed closed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertTitle>Startup details</AlertTitle>
              <AlertDescription className="break-words">{startupError}</AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter className="justify-end">
            <Button
              ref={retryButtonRef}
              aria-busy={isRetrying}
              className="w-full sm:w-auto"
              disabled={isRetrying}
              type="button"
              onClick={onRetry}
            >
              {isRetrying ? (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              ) : (
                <RotateCcw data-icon="inline-start" />
              )}
              <span aria-live="polite">{isRetrying ? "Retrying…" : "Retry startup"}</span>
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <Spinner aria-label="Loading Bucky" />
      )}
    </main>
  );
}
