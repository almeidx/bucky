import { useEffect, useState } from "react";

export const WORKSPACE_INLINE_INSPECTOR_QUERY = "(min-width: 1280px)";

export function useInlineWorkspaceInspector(): boolean {
  const [inlineInspector, setInlineInspector] = useState(matchesInlineInspector);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      const onResize = (): void => setInlineInspector(matchesInlineInspector());
      window.addEventListener("resize", onResize);
      onResize();
      return () => window.removeEventListener("resize", onResize);
    }

    const query = window.matchMedia(WORKSPACE_INLINE_INSPECTOR_QUERY);
    const onChange = (): void => setInlineInspector(query.matches);
    query.addEventListener("change", onChange);
    onChange();
    return () => query.removeEventListener("change", onChange);
  }, []);

  return inlineInspector;
}

function matchesInlineInspector(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(WORKSPACE_INLINE_INSPECTOR_QUERY).matches;
  }
  return window.innerWidth >= 1280;
}
