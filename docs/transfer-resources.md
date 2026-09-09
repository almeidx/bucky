# Transfer resources and history

Bucky limits each upload or download producer to 12 outstanding transfers (twice the
six-transfer connection concurrency). Recursive listings stop advancing at that limit.
Upload directories are read incrementally in filesystem order; they are no longer sorted
or fully collected before transfers start. Multiple operations share the connection limiter.
Active work is additional to the history limits below and is never evicted.

## History and export

Activity keeps the latest 200 terminal transfer rows and 20 terminal operation reports,
plus active transfers and reports. Individual retry actions remain available while their
failed or canceled transfer rows are retained. Report retry remains available for retained
retryable reports; failed upload items are streamed from a private session spool when retried.
Successful transfer contexts are released after the runner settles. Byte aggregates are
updated from outstanding transfers and accumulated totals, independently of retained rows.

Each report keeps a preview of the first 20 results in memory. Complete, sanitized results
are appended to private JSONL files under the state directory's `reports/` directory. The
report export action streams all results into a JSON file selected with the native save
dialog. It rejects missing, corrupt, or incomplete archives instead of exporting a partial
report. Archives survive restart while the report is retained; obsolete archives are removed
after recent-report persistence succeeds or during startup. Export already in progress can
finish even when its source report leaves history.

Retired download contexts with owned partial files are spooled under the existing private
temporary directory. Cleanup reads them incrementally and uses the same file identity checks
as live transfers. Eviction never deletes a partial file or discards its cleanup identity.
The persistent partial registry remains responsible for cleanup after restart. Runtime spools
are session data and follow the existing temporary-directory cleanup lifecycle.

These limits bound memory by active work and the history windows. Disk usage for a retained
report scales with its result count; session spools scale with failures and owned partials.
The application does not discard report results to meet a disk quota. Archive write failures
stop further scheduling and are reported as operation failures. If a retired partial-file
context cannot be spooled, Bucky keeps its ownership in memory, cancels producers, and
rejects new operations until restart; the protected in-flight window can temporarily exceed
the terminal-history limit. Export and retry read details
lazily; existing non-transfer mutation retry planners still materialize their requested retry
batch. This policy does not change their scheduling or file-lifecycle behavior.

## Publication and rendering

Progress and structural updates are coalesced at 100 ms. Completing or failing an operation
flushes its state immediately. Progress-only publication reuses sanitized detail previews and
updates summaries without re-normalizing history. Persistence has at most one in-flight write
and one request for a newer snapshot.

Activity virtualizes the combined report and transfer rows once a panel has more than 40 rows.
It renders the viewport, four overscan rows on either side, and at most one focused row.
Keyboard navigation brings the next row into view. Generated UI primitives are unchanged.

Deterministic regressions cover 2,000-item discovery, 5,000 runtime results, 10,000 archived
results, coalesced publication, complete export, owned-partial cleanup, and 1,200 renderer
rows. These are resource-bound checks, not production S3 throughput benchmarks.
