import type { DialogSource } from "../../state/dialogSources.js";

export interface UploadRequestTicket {
  id: number;
  source: DialogSource;
}

export interface UploadRequestSequence {
  begin(source: DialogSource): UploadRequestTicket;
  isLatest(ticket: UploadRequestTicket): boolean;
}

export function createUploadRequestSequence(): UploadRequestSequence {
  let latestRequestId = 0;
  return {
    begin(source) {
      latestRequestId += 1;
      return { id: latestRequestId, source };
    },
    isLatest(ticket) {
      return ticket.id === latestRequestId;
    },
  };
}
