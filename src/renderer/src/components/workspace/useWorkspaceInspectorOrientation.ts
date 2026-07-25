import { useCallback, useLayoutEffect, useState } from "react";

export const WORKSPACE_HORIZONTAL_INSPECTOR_MIN_WIDTH = 1272;
const WORKSPACE_HORIZONTAL_INSPECTOR_INITIAL_QUERY = "(min-width: 1528px)";

export interface WorkspaceInspectorOrientation {
  containerRef(element: HTMLDivElement | null): void;
  horizontalInspector: boolean;
}

export function useWorkspaceInspectorOrientation(): WorkspaceInspectorOrientation {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [horizontalInspector, setHorizontalInspector] = useState(matchesHorizontalInspector);
  const containerRef = useCallback((element: HTMLDivElement | null): void => {
    setContainer(element);
  }, []);

  useLayoutEffect(() => {
    if (!container) {
      return;
    }

    const update = (width: number): void => {
      setHorizontalInspector(width >= WORKSPACE_HORIZONTAL_INSPECTOR_MIN_WIDTH);
    };
    const updateFromElement = (): void => {
      update(container.getBoundingClientRect().width);
    };

    updateFromElement();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateFromElement);
      return () => window.removeEventListener("resize", updateFromElement);
    }

    let animationFrameId: number | undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.find((item) => item.target === container);
      if (entry) {
        if (animationFrameId !== undefined) {
          window.cancelAnimationFrame(animationFrameId);
        }
        animationFrameId = window.requestAnimationFrame(() => {
          animationFrameId = undefined;
          update(entry.contentRect.width);
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (animationFrameId !== undefined) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [container]);

  return { containerRef, horizontalInspector };
}

function matchesHorizontalInspector(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(WORKSPACE_HORIZONTAL_INSPECTOR_INITIAL_QUERY).matches;
  }
  return window.innerWidth >= 1280;
}
