import type { ReactElement } from "react";
import type { OperationReportDetailModel } from "./transferDrawerOperationReportItemModel.js";

interface OperationReportDetailsProps {
  details: OperationReportDetailModel[];
}

export function OperationReportDetails({ details }: OperationReportDetailsProps): ReactElement {
  return (
    <ul>
      {details.map((detail) => (
        <li key={detail.key}>
          <span className={detail.statusDotClassName} />
          <span>{detail.targetLabel}</span>
          <small>{detail.statusLine}</small>
          {detail.hint && <small>{detail.hint}</small>}
        </li>
      ))}
    </ul>
  );
}
