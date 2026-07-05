import { describe, expect, expectTypeOf, it } from "vitest";
import {
  buildOperationReportItemModel,
  buildTransferItemModel,
  type OperationReportDetailModel,
  type OperationReportItemModel,
  type TransferItemModel,
  type TransferLocalActionKind,
  type TransferLocalActionModel,
} from "./transferDrawerItemModel.js";
import {
  buildOperationReportItemModel as sourceBuildOperationReportItemModel,
  type OperationReportDetailModel as OperationReportDetailModelSource,
  type OperationReportItemModel as OperationReportItemModelSource,
} from "./transferDrawerOperationReportItemModel.js";
import {
  buildTransferItemModel as sourceBuildTransferItemModel,
  type TransferItemModel as TransferItemModelSource,
  type TransferLocalActionKind as TransferLocalActionKindSource,
  type TransferLocalActionModel as TransferLocalActionModelSource,
} from "./transferDrawerTransferItemModel.js";

describe("transferDrawerItemModel barrel", () => {
  it("re-exports transfer and operation report model builders", () => {
    expect(buildTransferItemModel).toBe(sourceBuildTransferItemModel);
    expect(buildOperationReportItemModel).toBe(sourceBuildOperationReportItemModel);
  });

  it("preserves exported model types", () => {
    expectTypeOf<TransferLocalActionKind>().toEqualTypeOf<TransferLocalActionKindSource>();
    expectTypeOf<TransferLocalActionModel>().toEqualTypeOf<TransferLocalActionModelSource>();
    expectTypeOf<TransferItemModel>().toEqualTypeOf<TransferItemModelSource>();
    expectTypeOf<OperationReportItemModel>().toEqualTypeOf<OperationReportItemModelSource>();
    expectTypeOf<OperationReportDetailModel>().toEqualTypeOf<OperationReportDetailModelSource>();
  });
});
