/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */
import type { ReactElement } from "react";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item.js";
import type { OperationReportDetailModel } from "./transferDrawerOperationReportItemModel.js";

interface OperationReportDetailsProps {
  details: OperationReportDetailModel[];
}

export function OperationReportDetails({ details }: OperationReportDetailsProps): ReactElement {
  return (
    <ItemGroup className="operation-report-details">
      {details.map((detail) => (
        <Item className="operation-report-detail" key={detail.key} role="listitem" size="xs">
          <ItemMedia>
            <span aria-hidden="true" className={detail.statusDotClassName} />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{detail.targetLabel}</ItemTitle>
            <ItemDescription>{detail.statusLine}</ItemDescription>
            {detail.hint && <ItemDescription>{detail.hint}</ItemDescription>}
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
