import { useRef } from "react";
import type { AppControllerActionRefs } from "./appControllerActionTypes.js";

export function useAppControllerRefs(): AppControllerActionRefs {
  const tableRef = useRef<HTMLDivElement>(null);
  const pathInputRef = useRef<HTMLInputElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  return { filterInputRef, pathInputRef, tableRef };
}
