import type { ConnectionId, DirectJumpResult } from "../../../../shared/types.js";
import { directJumpObjectPageForRows, resolvedDirectJumpObjectPage } from "./directJumpState.js";
import type { DirectJumpResultPlan } from "./directJumpResultPlanState.js";
import type { DirectJumpRunnerDependencies } from "./directJumpTypes.js";

interface DirectJumpResolvedUiOptions {
  connectionId: ConnectionId;
  dependencies: DirectJumpRunnerDependencies;
  result: DirectJumpResult;
  resultPlan: DirectJumpResultPlan;
}

export async function applyResolvedDirectJumpUi({
  connectionId,
  dependencies,
  result,
  resultPlan,
}: DirectJumpResolvedUiOptions): Promise<void> {
  dependencies.updateVisibleBucketStatus(result.bucket, "verified");
  if (result.rows) {
    const reachedCeiling = dependencies.isRowSoftCeilingReached(
      result.rows.rows.length,
      result.rows.isTruncated,
    );
    dependencies.setObjectPage(directJumpObjectPageForRows(result.rows, reachedCeiling));
    if (reachedCeiling) {
      dependencies.openRowSoftCeilingDialog(result.rows.rows.length);
    }
  } else {
    dependencies.setObjectPage(resolvedDirectJumpObjectPage);
  }
  if (result.selectedKey) {
    dependencies.focusActions.setFocusedRowId(resultPlan.selectedRow?.id);
    dependencies.focusActions.setNavigationRowId(resultPlan.selectedRow?.id);
    dependencies.setPreview(undefined);
    await dependencies.loadObjectDetailsForLocation(
      connectionId,
      result.bucket,
      result.selectedKey,
      false,
      resultPlan.targetSource,
    );
  } else {
    dependencies.focusActions.setFocusedRowId(undefined);
    dependencies.focusActions.setNavigationRowId(undefined);
    dependencies.cleanupActions.clearInspectorDetails();
    dependencies.setPreview(undefined);
  }
}
