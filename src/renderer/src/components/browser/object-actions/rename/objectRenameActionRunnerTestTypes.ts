import type { ObjectRenameApi } from "./objectRenameActionRunner.js";
import type { OptimisticRenameActions } from "./optimisticRenameActionTypes.js";

export type StartRename = ObjectRenameApi["startRename"];
export type ApplyOptimisticRename = OptimisticRenameActions["applyOptimisticSingleObjectRename"];
