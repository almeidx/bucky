import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { ConnectionEditorActions } from "../../app/connections/connectionEditorActionTypes.js";
import type { DialogRendererProps } from "../dialogs/DialogRenderer.types.js";
import { ConnectionForm } from "./ConnectionForm.js";
import type { ConnectionFormProps } from "./connectionFormTypes.js";

describe("connection form contracts", () => {
  it("keeps the public component props aligned with the exported contract", () => {
    expectTypeOf<ComponentProps<typeof ConnectionForm>>().toEqualTypeOf<ConnectionFormProps>();
  });

  it("keeps connection save callback contracts aligned", () => {
    expectTypeOf<ConnectionFormProps["onSubmit"]>().toEqualTypeOf<
      DialogRendererProps["saveConnection"]
    >();
    expectTypeOf<ConnectionFormProps["onSubmit"]>().toEqualTypeOf<
      ConnectionEditorActions["saveConnection"]
    >();
  });
});
