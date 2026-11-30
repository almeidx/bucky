import type { TransferDrawerOperationActions, TransferDrawerTransferActions } from "./transferDrawerTypes.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TransferActivityActions extends TransferDrawerTransferActions, TransferDrawerOperationActions {}
