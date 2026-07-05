import type { ReactElement } from "react";

interface VirtualPaddingRowProps {
  colSpan: number;
  height: number;
}

export function VirtualPaddingRow({ colSpan, height }: VirtualPaddingRowProps): ReactElement {
  return (
    <tr aria-hidden="true" className="virtual-padding-row">
      <td aria-label="Virtual scroll spacer" colSpan={colSpan} style={{ height }} />
    </tr>
  );
}
