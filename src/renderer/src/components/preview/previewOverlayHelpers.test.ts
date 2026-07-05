import { describe, expect, expectTypeOf, it } from "vitest";
import {
  buildPreviewOverlayBodyModel,
  buildPreviewOverlayFooterModel,
  buildPreviewOverlayHeaderModel,
  formatPreviewKind,
  isSafeImagePreviewDataUrl,
  previewOverlaySubtitle,
  previewOverlayTitle,
  type PreviewOverlayBodyModel,
  type PreviewOverlayFooterModel,
  type PreviewOverlayHeaderModel,
} from "./previewOverlayHelpers.js";
import {
  buildPreviewOverlayBodyModel as buildPreviewOverlayBodyModelSource,
  type PreviewOverlayBodyModel as PreviewOverlayBodyModelSource,
} from "./previewOverlayBodyModel.js";
import {
  buildPreviewOverlayFooterModel as buildPreviewOverlayFooterModelSource,
  type PreviewOverlayFooterModel as PreviewOverlayFooterModelSource,
} from "./previewOverlayFooterModel.js";
import {
  buildPreviewOverlayHeaderModel as buildPreviewOverlayHeaderModelSource,
  type PreviewOverlayHeaderModel as PreviewOverlayHeaderModelSource,
} from "./previewOverlayHeaderModel.js";
import {
  formatPreviewKind as formatPreviewKindSource,
  isSafeImagePreviewDataUrl as isSafeImagePreviewDataUrlSource,
  previewOverlaySubtitle as previewOverlaySubtitleSource,
  previewOverlayTitle as previewOverlayTitleSource,
} from "./previewOverlayPreviewModel.js";

describe("previewOverlayHelpers", () => {
  it("re-exports split overlay helper values and types", () => {
    expect(buildPreviewOverlayBodyModel).toBe(buildPreviewOverlayBodyModelSource);
    expect(buildPreviewOverlayFooterModel).toBe(buildPreviewOverlayFooterModelSource);
    expect(buildPreviewOverlayHeaderModel).toBe(buildPreviewOverlayHeaderModelSource);
    expect(formatPreviewKind).toBe(formatPreviewKindSource);
    expect(isSafeImagePreviewDataUrl).toBe(isSafeImagePreviewDataUrlSource);
    expect(previewOverlaySubtitle).toBe(previewOverlaySubtitleSource);
    expect(previewOverlayTitle).toBe(previewOverlayTitleSource);
    expectTypeOf<PreviewOverlayBodyModel>().toEqualTypeOf<PreviewOverlayBodyModelSource>();
    expectTypeOf<PreviewOverlayFooterModel>().toEqualTypeOf<PreviewOverlayFooterModelSource>();
    expectTypeOf<PreviewOverlayHeaderModel>().toEqualTypeOf<PreviewOverlayHeaderModelSource>();
  });
});
