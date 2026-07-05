import { useSelector } from "@tanstack/react-store";
import type { OperationReport, TransferItem } from "../../../shared/types.js";
import { transferActivityStore, type TransferActivityState } from "./transferActivityStoreCore.js";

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
