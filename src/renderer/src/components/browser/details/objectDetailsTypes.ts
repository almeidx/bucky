import type { ConnectionId, HeadObjectDetails } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";

export type LoadObjectDetailsForLocation = (
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  includeTags?: boolean,
  expectedSource?: DialogSource,
) => Promise<HeadObjectDetails | undefined>;
