import { Fragment, type ReactElement } from "react";
import type { DiagnosticEntryModel } from "./diagnosticsPanelModel.js";

interface DiagnosticsEntriesListProps {
  entries: DiagnosticEntryModel[];
}

export function DiagnosticsEntriesList({ entries }: DiagnosticsEntriesListProps): ReactElement {
  return (
    <ul aria-label="Diagnostic entries" className="diagnostics-list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <article>
            <strong>{entry.operation}</strong>
            <span>{entry.message}</span>
            <dl>
              {entry.details.map((detail) => (
                <Fragment key={detail.label}>
                  <dt>{detail.label}</dt>
                  <dd>{detail.value}</dd>
                </Fragment>
              ))}
            </dl>
            {entry.raw && <pre>{entry.raw}</pre>}
          </article>
        </li>
      ))}
    </ul>
  );
}
