import { useSelector } from "@tanstack/react-store";
import type { OperationReport, TransferItem } from "../../../shared/types.js";
import { sessionStore, type Update, withField } from "./appSession.js";

interface TransferActivityState {
	dismissedWarningKeys: ReadonlySet<string>;
	reports: OperationReport[];
	transfers: TransferItem[];
}

const INITIAL_TRANSFER_ACTIVITY_STATE: TransferActivityState = {
	dismissedWarningKeys: new Set(),
	reports: [],
	transfers: [],
};

export const transferActivityStore = sessionStore(INITIAL_TRANSFER_ACTIVITY_STATE, (store) => ({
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
	reset(): void {
		store.setState(() => INITIAL_TRANSFER_ACTIVITY_STATE);
	},
	setField<K extends keyof TransferActivityState>(key: K, update: Update<TransferActivityState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
}));

export function dismissWarning(key: string): void {
	transferActivityStore.actions.dismissWarning(key);
}

export function resetTransferActivity(): void {
	transferActivityStore.actions.reset();
}

export function setDismissedWarningKeys(update: Update<ReadonlySet<string>>): void {
	transferActivityStore.actions.setField("dismissedWarningKeys", update);
}

export function setReports(update: Update<OperationReport[]>): void {
	transferActivityStore.actions.setField("reports", update);
}

export function setTransfers(update: Update<TransferItem[]>): void {
	transferActivityStore.actions.setField("transfers", update);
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
