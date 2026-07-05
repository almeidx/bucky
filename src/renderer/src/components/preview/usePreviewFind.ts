import { useHotkeys } from "@tanstack/react-hotkeys";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect, useRef, useState } from "react";
import { controlOrMetaHotkeys } from "../../shortcuts/appKeyboardShortcutHelpers.js";

interface PreviewFindState {
  bodyRef: RefObject<HTMLDivElement | null>;
  findInputRef: RefObject<HTMLInputElement | null>;
  findQuery: string;
  setFindQuery: Dispatch<SetStateAction<string>>;
}

export function usePreviewFind(previewText: string | undefined): PreviewFindState {
  const [findQuery, setFindQuery] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  useHotkeys(
    controlOrMetaHotkeys("F", () => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }),
    {
      ignoreInputs: false,
      preventDefault: true,
      stopPropagation: true,
      target: typeof document === "undefined" ? null : document,
    },
  );

  useEffect(() => {
    if (!findQuery) {
      return;
    }
    const firstMatch = bodyRef.current?.querySelector(".preview-find-match");
    if (firstMatch instanceof HTMLElement && typeof firstMatch.scrollIntoView === "function") {
      firstMatch.scrollIntoView({ block: "center" });
    }
  }, [findQuery, previewText]);

  return { bodyRef, findInputRef, findQuery, setFindQuery };
}
