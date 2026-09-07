import {
  Braces,
  Calculator,
  Copy,
  Globe,
  Download,
  Edit3,
  File,
  KeyRound,
  Link,
  Plus,
  Tags,
  Trash2,
} from "lucide-react";
import type { ReactElement } from "react";
import type { SelectionContextMenuItem } from "./selectionContextMenuModel.js";

export function SelectionContextMenuItemIcon({
  item,
}: {
  item: SelectionContextMenuItem;
}): ReactElement {
  switch (item.id) {
    case "open-new-tab":
      return <Plus />;
    case "download":
    case "download-options":
      return <Download />;
    case "rename":
      return <Edit3 />;
    case "copy-remote":
      return <Copy />;
    case "calculate-size":
      return <Calculator />;
    case "delete":
      return <Trash2 />;
    case "copy-keys":
      return <KeyRound />;
    case "copy-public-url":
      return <Globe />;
    case "copy-uris":
    case "presign":
      return <Link />;
    case "preview":
      return <File />;
    case "tags":
      return <Tags />;
    case "metadata":
      return <Braces />;
  }
}
