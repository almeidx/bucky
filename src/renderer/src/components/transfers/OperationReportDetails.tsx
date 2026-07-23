/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */
import type { ReactElement } from "react";
import { Badge } from "../ui/badge.js";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item.js";
import type { OperationReportDetailModel } from "./transferDrawerOperationReportItemModel.js";

interface OperationReportDetailsProps {
  details: OperationReportDetailModel[];
}

export function OperationReportDetails({ details }: OperationReportDetailsProps): ReactElement {
  return (
    <ItemGroup>
      {details.map((detail) => (
        <Item key={detail.key} role="listitem" size="xs" variant="outline">
          <ItemMedia>
            <Badge variant={detail.statusVariant}>{detail.statusLabel}</Badge>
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
