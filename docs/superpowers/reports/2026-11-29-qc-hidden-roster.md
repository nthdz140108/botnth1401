# QC hidden-group roster repair — 2026-11-29

## Change

`getuser`, QC and the exported roster scanner now use the same `loadGroupRoster` pipeline: ordinary group metadata, detailed `getgi/v2` enumeration, then batched profile hydration.

The preceding code already shared a pagination helper, but could skip it when a cached metadata count matched the supplied total. Hidden-group settings now force the detailed endpoint even in that case. Missing `hasMoreMember` no longer prematurely ends pagination when the detailed total shows remaining members.

Hidden-roster readiness uses the distinct UID set enumerated by the detailed endpoint and its own total/end-of-pagination evidence. Cached role IDs, `currentMems`, empty responses and creator/admin metadata cannot make an incomplete detailed roster appear complete. Stale cached IDs are excluded from a hidden group's send candidates once detailed enumeration is available. Unknown totals require explicit end-of-pagination evidence.

QC uses those shared scan results as its recipient source. If a hidden scan is missing, denied, repeated, truncated or otherwise unverified, it skips that group and reports `quét ẩn chưa đầy đủ`, rather than silently sending to admins only. Independently verified groups can continue. Checkpoints record the scan source (`getgi/v2` or `getmg-v2`) and detailed count. Existing deduplication, bot exclusion, permissions, pacing, session-loss, timeout and rate-limit handling remain in place.

## Verification

- Regression tests were observed failing before fixes for the matching admin-only cached total, missing pagination flags, and hidden missing/denied/empty/metadata-only/truncated responses.
- Final focused run: **136 passed, 0 failed**. Includes QC, getuser, detailed endpoint wire payload/error handling, catalog release defaults, outbound echo registry and limiter tests.
- Tests compare the exact candidate UID set between QC and getuser; cover stale cached admins, unknown totals without end markers, visible-group independence and session loss during profile lookup.
- ESLint on all three production files and `git diff --check` passed.
- Independent review identified an initial cached-count readiness flaw; the final implementation and regressions address it, and the follow-up review found no blockers.
- The full project suite was not repeated for this roster change. The earlier incomplete whole-project run and its unrelated failures remain documented in `2026-11-29-qc-send-repair.md`; no whole-project green result is claimed.

## VPS and live read-only evidence

Runtime commit: `faaa55aad434499e837271057840b97313de977a`, pushed to `mybot-vps/codex/locmem-recovery` and deployed through the incremental updater. Apply returned `confirmed`. Independent updater status, current release symlink and SHA-256 checks matched all three changed runtime files. Main reported listener connected and startup phase ready; the bridge, Main and five child processes in the updated fleet were online.

A diagnostic used the logged-in Main API and the deployed shared loader against the previously selected real hidden group. It exposed only the three read methods needed by the loader, and sent no Zalo messages:

- Ordinary group metadata: **8 members**, reported total **251**.
- Hidden-members flag: enabled.
- Detailed endpoint: page 1 returned **251 distinct enumerated UIDs**, verified complete.
- Hydrated profile names: **251**.
- Ordinary members excluding the bot and trusted owner/deputy IDs: **243**.
- Real outbound messages from this read-only validation: **0**.

Temporary diagnostic inspection was closed and its loopback port was independently verified closed. Member names, UID lists, session credentials and group identifiers are not included in this public report.

This establishes live hidden-roster retrieval and QC/getuser source parity. A full private-message campaign to all 251 recipients was not replayed, so delivery to every member is not claimed.
