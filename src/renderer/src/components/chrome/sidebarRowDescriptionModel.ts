type SidebarRowKind = "bucket" | "connection";

export interface SidebarRowDescriptionModel {
  ariaDescribedBy: string;
  statusId: string;
  summary?: {
    id: string;
    text: string;
  };
}

export function buildSidebarRowDescriptionModel(
  kind: SidebarRowKind,
  identifier: string,
  summaryParts: readonly (string | undefined)[],
): SidebarRowDescriptionModel {
  const idPrefix = `sidebar-${kind}-${encodeDomIdSegment(identifier)}`;
  const statusId = `${idPrefix}-status`;
  const summaryText = summaryParts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  if (!summaryText) {
    return {
      ariaDescribedBy: statusId,
      statusId,
    };
  }

  const summaryId = `${idPrefix}-summary`;
  return {
    ariaDescribedBy: `${summaryId} ${statusId}`,
    statusId,
    summary: {
      id: summaryId,
      text: summaryText,
    },
  };
}

function encodeDomIdSegment(value: string): string {
  const encoded = Array.from(value, (character) => {
    const codePoint = character.codePointAt(0);
    return `u${codePoint?.toString(16) ?? "0"}`;
  }).join("-");

  return encoded || "empty";
}
