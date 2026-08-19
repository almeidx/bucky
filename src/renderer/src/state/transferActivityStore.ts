import { createStore, useSelector } from "@tanstack/react-store";
import { type OperationReport, type TransferItem } from "../../../shared/types.js";

export interface TransferActivityState {
  dismissedWarningKeys: ReadonlySet<string>;
  reports: OperationReport[];
  transfers: TransferItem[];
}

export type ArrayUpdater<T> = T[] | ((current: T[]) => T[]);
export type WarningKeysUpdater =
  | ReadonlySet<string>
  | ((current: ReadonlySet<string>) => ReadonlySet<string>);

export const INITIAL_TRANSFER_ACTIVITY_STATE: TransferActivityState = {
  dismissedWarningKeys: new Set(),
  reports: [],
  transfers: [],
};

export const transferActivityStore = createStore(INITIAL_TRANSFER_ACTIVITY_STATE, (store) => ({
  dismissWarning(key: string): void {
    store.setState((state) => {
      if (state.dismissedWarningKeys.has(key)) {
        return state;
      }
      return {
        ...state,
        dismissedWarningKeys: new Set(state.dismissedWarningKeys).add(key),
      };
    });
  },
  resetTransferActivity(): void {
    store.setState(() => INITIAL_TRANSFER_ACTIVITY_STATE);
  },
  setDismissedWarningKeys(update: WarningKeysUpdater): void {
    store.setState((state) => {
      const dismissedWarningKeys =
        typeof update === "function" ? update(state.dismissedWarningKeys) : update;
      return dismissedWarningKeys === state.dismissedWarningKeys
        ? state
        : { ...state, dismissedWarningKeys };
    });
  },
  setReports(update: ArrayUpdater<OperationReport>): void {
    store.setState((state) => {
      const reports = typeof update === "function" ? update(state.reports) : update;
      return reports === state.reports ? state : { ...state, reports };
    });
  },
  setTransfers(update: ArrayUpdater<TransferItem>): void {
    store.setState((state) => {
      const transfers = typeof update === "function" ? update(state.transfers) : update;
      return transfers === state.transfers ? state : { ...state, transfers };
    });
  },
}));

export function dismissWarning(key: string): void {
  transferActivityStore.actions.dismissWarning(key);
}

export function resetTransferActivity(): void {
  transferActivityStore.actions.resetTransferActivity();
}

export function setDismissedWarningKeys(update: WarningKeysUpdater): void {
  transferActivityStore.actions.setDismissedWarningKeys(update);
}

export function setReports(update: ArrayUpdater<OperationReport>): void {
  transferActivityStore.actions.setReports(update);
}

export function setTransfers(update: ArrayUpdater<TransferItem>): void {
  transferActivityStore.actions.setTransfers(update);
}

export function useTransferActivityState(): TransferActivityState {
  return useSelector(transferActivityStore);
}

export function useDismissedWarningKeys(): ReadonlySet<string> {
  return useSelector(transferActivityStore, (state) => state.dismissedWarningKeys);
}

export function useTransferReports(): OperationReport[] {
  return useSelector(transferActivityStore, (state) => state.reports);
}

export function useTransfers(): TransferItem[] {
  return useSelector(transferActivityStore, (state) => state.transfers);
}
