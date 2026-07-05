import { ReactElement } from "react";
import { Folder } from "lucide-react";
import { Textarea } from "../ui/textarea.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionBucketsSectionProps {
  form: ConnectionFormApi;
}

export function ConnectionBucketsSection({ form }: ConnectionBucketsSectionProps): ReactElement {
  return (
    <section className="connection-section">
      <h3>
        <Folder />
        Buckets
      </h3>
      <div className="connection-field-grid">
        <form.Field name="pinnedBuckets">
          {(field) => (
            <label className="connection-field span-2" htmlFor="connection-pinned-buckets">
              <span>Pinned buckets</span>
              <Textarea
                aria-label="Pinned buckets"
                id="connection-pinned-buckets"
                name={field.name}
                placeholder="one-bucket-per-line"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            </label>
          )}
        </form.Field>
      </div>
    </section>
  );
}
