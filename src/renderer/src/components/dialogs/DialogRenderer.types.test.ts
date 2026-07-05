import { describe, expectTypeOf, it } from "vitest";
import type {
  ConnectionDialogContentProps,
  LoadDialogContentProps,
  ObjectDialogContentProps,
  TransferDialogContentProps,
} from "./DialogRenderer.types.js";

type HasKey<T, K extends PropertyKey> = K extends keyof T ? true : false;

describe("DialogRenderer family content prop contracts", () => {
  it("keeps connection dialogs on connection-scoped actions", () => {
    expectTypeOf<HasKey<ConnectionDialogContentProps, "saveConnection">>().toEqualTypeOf<true>();
    expectTypeOf<HasKey<ConnectionDialogContentProps, "confirmDownload">>().toEqualTypeOf<false>();
    expectTypeOf<HasKey<ConnectionDialogContentProps, "confirmDelete">>().toEqualTypeOf<false>();
  });

  it("keeps object dialogs on object-scoped actions", () => {
    expectTypeOf<HasKey<ObjectDialogContentProps, "confirmRename">>().toEqualTypeOf<true>();
    expectTypeOf<HasKey<ObjectDialogContentProps, "confirmUpload">>().toEqualTypeOf<false>();
    expectTypeOf<HasKey<ObjectDialogContentProps, "saveConnection">>().toEqualTypeOf<false>();
  });

  it("keeps transfer dialogs on transfer-scoped actions", () => {
    expectTypeOf<HasKey<TransferDialogContentProps, "confirmDownload">>().toEqualTypeOf<true>();
    expectTypeOf<HasKey<TransferDialogContentProps, "confirmRename">>().toEqualTypeOf<false>();
    expectTypeOf<HasKey<TransferDialogContentProps, "confirmLoadAll">>().toEqualTypeOf<false>();
  });

  it("keeps load dialogs on load-scoped actions", () => {
    expectTypeOf<HasKey<LoadDialogContentProps, "confirmLoadAll">>().toEqualTypeOf<true>();
    expectTypeOf<HasKey<LoadDialogContentProps, "confirmUpload">>().toEqualTypeOf<false>();
    expectTypeOf<HasKey<LoadDialogContentProps, "confirmDeleteBucket">>().toEqualTypeOf<false>();
  });
});
