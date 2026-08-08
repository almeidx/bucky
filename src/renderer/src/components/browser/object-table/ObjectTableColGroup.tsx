import type { Column } from "@tanstack/react-table";
import type { ReactElement } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableColumnMeta, type ObjectTableFeatures } from "./objectTableColumnMetadata.js";

interface ObjectTableColGroupProps {
  leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
}

export function ObjectTableColGroup({ leafColumns }: ObjectTableColGroupProps): ReactElement {
  return (
    <colgroup>
      {leafColumns.map((column) => (
        <col className={objectTableColumnMeta(column).colClassName} key={column.id} />
      ))}
    </colgroup>
  );
}
