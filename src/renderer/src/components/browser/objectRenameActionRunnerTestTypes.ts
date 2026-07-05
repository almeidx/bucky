import type { ObjectRenameApi } from "./objectRenameActionRunner.js";
import type { OptimisticRenameActions } from "./optimisticRenameActionRunner.js";

export type StartRename = ObjectRenameApi["startRename"];
export type ApplyOptimisticRename = OptimisticRenameActions["applyOptimisticSingleObjectRename"];
