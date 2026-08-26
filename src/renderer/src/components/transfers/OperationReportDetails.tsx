/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */
import type { ReactElement } from "react";
import { Badge } from "../ui/badge.js";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item.js";
import type { OperationReportDetailModel } from "./transferDrawerOperationReportItemModel.js";

interface OperationReportDetailsProps {
  label: string;
  details: OperationReportDetailModel[];
}

export function OperationReportDetails({
  details,
  label,
}: OperationReportDetailsProps): ReactElement {
  return (
    <ItemGroup aria-label={label}>
      {details.map((detail) => (
        <Item className="min-w-0" key={detail.key} role="listitem" size="xs" variant="outline">
          <ItemMedia>
            <Badge variant={detail.statusVariant}>{detail.statusLabel}</Badge>
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="line-clamp-none w-full min-w-0 break-words">
              {detail.targetLabel}
            </ItemTitle>
            <ItemDescription className="line-clamp-none break-words">
              {detail.message}
            </ItemDescription>
            {detail.hint && (
              <ItemDescription className="line-clamp-none break-words">
                {detail.hint}
              </ItemDescription>
            )}
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
