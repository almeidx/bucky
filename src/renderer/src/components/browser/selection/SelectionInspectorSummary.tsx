import type { ReactElement } from "react";
import { formatBytes } from "../../../../../shared/model.js";
import {
  formatRowTypeForDisplay,
  formatS3UriForDisplay,
  formatTimestamp,
  pluralize,
} from "../../../formatters.js";
import type { SelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorSummaryProps {
  bucket?: string;
  model: SelectionInspectorModel;
  selectedCount: number;
}

export function SelectionInspectorSummary({
  bucket,
  model,
  selectedCount,
}: SelectionInspectorSummaryProps): ReactElement {
  return (
    <>
      <h2>{model.title}</h2>
      <dl>
        <dt>Bucket</dt>
        <dd>{bucket ?? ""}</dd>
        <dt>Selected</dt>
        <dd>{pluralize(selectedCount, "item")}</dd>
        <dt>Objects</dt>
        <dd>{pluralize(model.objectCount, "object")}</dd>
        <dt>Prefixes</dt>
        <dd>{pluralize(model.prefixCount, "prefix", "prefixes")}</dd>
        {model.showFolderMarkers && (
          <>
            <dt>Folder markers</dt>
            <dd>{pluralize(model.folderMarkerCount, "marker")}</dd>
          </>
        )}
        {model.showLoadedSize && (
          <>
            <dt>Loaded size</dt>
            <dd>{formatBytes(model.loadedBytes)}</dd>
          </>
        )}
        {model.singleRow && (
          <>
            <dt>Type</dt>
            <dd>{formatRowTypeForDisplay(model.singleRow)}</dd>
            <dt>Key</dt>
            <dd>{model.singleRow.key}</dd>
            <dt>S3 URI</dt>
            <dd>{formatS3UriForDisplay(bucket, model.singleRow.key)}</dd>
            <dt>Storage class</dt>
            <dd>{model.singleRow.storageClass ?? ""}</dd>
            <dt>Last modified</dt>
            <dd>{formatTimestamp(model.singleRow.lastModified)}</dd>
          </>
        )}
      </dl>
    </>
  );
}
