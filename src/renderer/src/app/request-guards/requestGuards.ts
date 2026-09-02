import { useEffect, useState } from "react";
import { createRequestGuards } from "./requestGuardRunner.js";
import type { RequestGuardsOptions } from "./requestGuardTypes.js";

export type { LoadAllCancelState, PageListCancelState } from "./requestGuardTypes.js";

export function useRequestGuards({ setLoadAllRequest, setPageListRequest }: RequestGuardsOptions) {
  const [guards] = useState(() => createRequestGuards({ setLoadAllRequest, setPageListRequest }));

  useEffect(() => guards.resetRequestGuards, [guards]);

  return guards;
}
