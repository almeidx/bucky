import type { BuckyApi } from "../../../preload/api.js";
import type { RendererSnapshot } from "../../../shared/types.js";
import { makeConfigApiMocks } from "./appTestApiConfigMocks.js";
import { createAppTestApiContext } from "./appTestApiContext.js";
import { makeObjectApiMocks } from "./appTestApiObjectMocks.js";
import { makeOperationApiMocks } from "./appTestApiOperationMocks.js";
import { makeStateApiMocks } from "./appTestApiStateMocks.js";

export function makeApi(snapshot: RendererSnapshot): BuckyApi {
  const context = createAppTestApiContext(snapshot);
  return {
    ...makeConfigApiMocks(context),
    ...makeObjectApiMocks(),
    ...makeOperationApiMocks(),
    ...makeStateApiMocks(context),
  };
}
