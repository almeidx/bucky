import { useReducer, useState } from "react";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createTransferActivityActions,
  type TransferActivityActionApi,
  type TransferActivityActions,
} from "./transferActivityActionRunner.js";

interface TransferActivityActionsOptions {
  api: TransferActivityActionApi;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { TransferActivityActions };

export function useTransferActivityActions({
  api,
  setObjectPage,
}: TransferActivityActionsOptions): TransferActivityActions {
  const [, renderPendingActions] = useReducer((revision: number) => revision + 1, 0);
  const [clipboard] = useState(() => navigator.clipboard);
  const [pendingActionKeys] = useState(() => new Set<string>());
  return createTransferActivityActions(
    {
      api,
      clipboard,
      onPendingActionsChange: renderPendingActions,
      setObjectPage,
    },
    pendingActionKeys,
  );
}
