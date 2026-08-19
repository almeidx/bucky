import { useCallback, useLayoutEffect, useRef, useState } from "react";

export const APP_SIDEBAR_OVERLAY_MAX_WIDTH = 1100;
export const APP_SIDEBAR_OVERLAY_QUERY = `(max-width: ${APP_SIDEBAR_OVERLAY_MAX_WIDTH}px)`;

const SIDEBAR_SURFACE_SELECTOR = "[data-workspace-sidebar-surface]";
const SIDEBAR_CONTEXT_MENU_SELECTOR = '[role="menu"][aria-label="Bucket actions"]';
const SIDEBAR_TRIGGER_SELECTOR = "[data-slot='sidebar-trigger']";

export interface ResponsiveAppSidebarLayout {
  open: boolean;
  overlay: boolean;
  onOpenChange(open: boolean): void;
}

export function useResponsiveAppSidebar(): ResponsiveAppSidebarLayout {
  const [overlay, setOverlay] = useState(matchesSidebarOverlay);
  const [dockedOpen, setDockedOpen] = useState(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const overlayRef = useRef(overlay);
  const focusTriggerAfterTransitionRef = useRef(false);

  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia(APP_SIDEBAR_OVERLAY_QUERY);
    const update = (nextOverlay: boolean): void => {
      if (nextOverlay === overlayRef.current) {
        return;
      }

      const activeElement = document.activeElement;
      focusTriggerAfterTransitionRef.current =
        activeElement instanceof HTMLElement &&
        (activeElement.closest(SIDEBAR_SURFACE_SELECTOR) !== null ||
          activeElement.closest(SIDEBAR_CONTEXT_MENU_SELECTOR) !== null);
      overlayRef.current = nextOverlay;
      if (!nextOverlay) {
        setOverlayOpen(false);
      }
      setOverlay(nextOverlay);
    };
    const onChange = (event: MediaQueryListEvent): void => update(event.matches);

    update(mediaQuery.matches);
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);

  useLayoutEffect(() => {
    if (!focusTriggerAfterTransitionRef.current) {
      return;
    }
    focusTriggerAfterTransitionRef.current = false;
    document.querySelector<HTMLElement>(SIDEBAR_TRIGGER_SELECTOR)?.focus();
  }, [overlay]);

  const onOpenChange = useCallback(
    (open: boolean): void => {
      if (overlay) {
        setOverlayOpen(open);
      } else {
        setDockedOpen(open);
      }
    },
    [overlay],
  );

  return {
    open: overlay ? overlayOpen : dockedOpen,
    overlay,
    onOpenChange,
  };
}

function matchesSidebarOverlay(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(APP_SIDEBAR_OVERLAY_QUERY).matches;
  }
  return window.innerWidth <= APP_SIDEBAR_OVERLAY_MAX_WIDTH;
}
