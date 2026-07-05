import { Copy, FolderOpen, Plus, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import type { BucketContextMenuItem } from "./bucketContextMenuModel.js";

export function BucketContextMenuItemIcon({ item }: { item: BucketContextMenuItem }): ReactElement {
  switch (item.id) {
    case "copy-name":
      return <Copy />;
    case "delete":
      return <Trash2 />;
    case "open":
      return <FolderOpen />;
    case "open-new-tab":
      return <Plus />;
  }
}
