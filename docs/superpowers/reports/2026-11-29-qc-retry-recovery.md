# QC refusal recovery

The failed 250-recipient checkpoint has no way to continue using the original recipient set. Starting a new campaign discards its delivery history. Continuing through hundreds of identical refusals also consumes the entire roster while the sending condition remains unresolved.

## Change

- Pause after five consecutive definite application refusals with code 123; retain untouched recipients. Mixed 126/127 refusals do not imply a global account restriction and do not trigger this rule. HTTP/application 429, session loss and ambiguous send timeout retain their existing stopping behavior.
- Add `qc retry` for the original high-admin actor in the original chat. It prompts for content again, then enters the existing broadcast workload lane. It reuses the saved roster and campaign ID rather than rescanning or creating a new campaign.
- Attempt untouched recipients first, then definite failures. Previously failed entries retain their status until actually attempted, preventing repeated retries from starving later untouched recipients.
- Skip successful and ambiguous recipients, including restart-recovered inflight entries. There is no automatic replay of an ambiguous POST or automatic background retry after restart.
- Existing checkpoints remain readable; no credential, account or recipient migration is required. Checkpoints store no new content payload.

## Evidence and limits

Before implementation, tests failed for missing retry, missing ownership enforcement and draining the entire 251-member fixture after repeated code123 responses. Additional red-green regressions caught early content capture while a retry prompt was pending, obsolete refusal counts in reports, and starvation across three consecutive retries.

The final focused QC/content/session/hidden-roster/limiter suite passed 134 tests with zero failures. ESLint passed for both production modules and `git diff --check` passed. An independent review found the repeated-retry starvation bug; it was reproduced in a regression, fixed, and the follow-up review found no remaining blocker.

This is a campaign recovery repair. It does not identify or remove the provider condition behind code123 and does not guarantee acceptance by all 250 recipients. The previous unchanged-runtime single-recipient live ACKs remain scoped evidence, not full-campaign acceptance. No full real campaign was replayed to validate this change.
