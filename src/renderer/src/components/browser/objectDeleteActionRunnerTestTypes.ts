import type { ObjectDeleteApi } from "./objectDeleteActionRunner.js";
import type { OptimisticDeleteActions } from "./optimisticDeleteActionRunner.js";

export type BucketVersioning = ObjectDeleteApi["bucketVersioning"];
export type StartDelete = ObjectDeleteApi["startDelete"];
export type ApplyOptimisticDelete = OptimisticDeleteActions["applyOptimisticDelete"];
