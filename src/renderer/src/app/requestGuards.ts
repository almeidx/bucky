import { useEffect, useRef } from "react";
import { createRequestGuards, type RequestGuards } from "./requestGuardRunner.js";
import type { RequestGuardsOptions } from "./requestGuardTypes.js";

export type { LoadAllCancelState, PageListCancelState } from "./requestGuardTypes.js";

export function useRequestGuards({ setLoadAllRequest, setPageListRequest }: RequestGuardsOptions) {
  const guardsRef = useRef<RequestGuards | undefined>(undefined);
  guardsRef.current ??= createRequestGuards({
    setLoadAllRequest,
    setPageListRequest,
  });

  useEffect(() => guardsRef.current?.resetRequestGuards, []);

  return guardsRef.current;
}
