import { useCallback, useLayoutEffect, useRef, useState } from "react";

export const WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH = 880;
const WORKSPACE_TOOLBAR_INITIAL_WIDE_QUERY = "(min-width: 1280px)";
const WORKSPACE_TOOLBAR_CONTROL_SELECTOR = "[data-workspace-toolbar-control]";

type WorkspaceToolbarControl =
  | "actions-menu"
  | "inspector"
  | "new-folder"
  | "new-text-file"
  | "refresh"
  | "theme"
  | "transfers"
  | "upload";

export interface WorkspaceToolbarLayout {
  compact: boolean;
  toolbarRef(element: HTMLDivElement | null): void;
}

export function useWorkspaceToolbarLayout(): WorkspaceToolbarLayout {
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [compact, setCompact] = useState(matchesCompactToolbar);
  const compactRef = useRef(compact);
  const pendingFocusRef = useRef<WorkspaceToolbarControl | undefined>(undefined);
  const toolbarRef = useCallback((element: HTMLDivElement | null): void => {
    setToolbar(element);
  }, []);

  useLayoutEffect(() => {
    if (!toolbar) {
      return;
    }

    const update = (width: number): void => {
      if (width <= 0) {
        return;
      }
      const nextCompact = width <= WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH;
      if (nextCompact === compactRef.current) {
        return;
      }
      pendingFocusRef.current = focusedToolbarControl();
      compactRef.current = nextCompact;
      setCompact(nextCompact);
    };
    const updateFromElement = (): void => {
      update(toolbar.getBoundingClientRect().width);
    };

    updateFromElement();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateFromElement);
      return () => window.removeEventListener("resize", updateFromElement);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries.find((item) => item.target === toolbar);
      if (entry) {
        update(entry.contentRect.width);
      }
    });
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, [toolbar]);

  useLayoutEffect(() => {
    const focusedControl = pendingFocusRef.current;
    pendingFocusRef.current = undefined;
    if (!toolbar || !focusedControl) {
      return;
    }

    const preferredControl = compact
      ? compactFocusTarget(focusedControl)
      : wideFocusTarget(focusedControl);
    const fallbackControl = compact ? "actions-menu" : "refresh";
    const preferredTarget = toolbarControl(toolbar, preferredControl);
    const fallbackTarget = toolbarControl(toolbar, fallbackControl);
    if (!focusToolbarControl(preferredTarget)) {
      focusToolbarControl(fallbackTarget);
    }
  }, [compact, toolbar]);

  return { compact, toolbarRef };
}

function matchesCompactToolbar(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (typeof window.matchMedia === "function") {
    return !window.matchMedia(WORKSPACE_TOOLBAR_INITIAL_WIDE_QUERY).matches;
  }
  return window.innerWidth < 1280;
}

function focusedToolbarControl(): WorkspaceToolbarControl | undefined {
  const activeElement = document.activeElement;
  if (!(activeElement instanceof HTMLElement)) {
    return undefined;
  }
  const control = activeElement.closest<HTMLElement>(WORKSPACE_TOOLBAR_CONTROL_SELECTOR)?.dataset
    .workspaceToolbarControl;
  return isWorkspaceToolbarControl(control) ? control : undefined;
}

function wideFocusTarget(control: WorkspaceToolbarControl): WorkspaceToolbarControl {
  return control === "actions-menu" ? "refresh" : control;
}

function compactFocusTarget(control: WorkspaceToolbarControl): WorkspaceToolbarControl {
  return control === "refresh" ? "refresh" : "actions-menu";
}

function toolbarControl(
  toolbar: HTMLElement,
  control: WorkspaceToolbarControl,
): HTMLElement | null {
  return toolbar.querySelector<HTMLElement>(`[data-workspace-toolbar-control="${control}"]`);
}

function focusToolbarControl(control: HTMLElement | null): boolean {
  if (!control || (control instanceof HTMLButtonElement && control.disabled)) {
    return false;
  }
  control.focus();
  return document.activeElement === control;
}

function isWorkspaceToolbarControl(value: string | undefined): value is WorkspaceToolbarControl {
  return (
    value === "actions-menu" ||
    value === "inspector" ||
    value === "new-folder" ||
    value === "new-text-file" ||
    value === "refresh" ||
    value === "theme" ||
    value === "transfers" ||
    value === "upload"
  );
}
