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

## Deployment acceptance

Pushed runtime commit `a0cac74d04f3faa1c865aa7cc7b7d49b5b4bca1c` to `mybot-vps/codex/locmem-recovery`. The incremental updater confirmed the VPS release, modifying only the two QC production modules. A concurrent autodownload change at base `059d294` was retained.

On the deployed VPS, an isolated checkpoint fixture exercised the real session and workload broker after checkpoint reload. It attempted the untouched recipient before the refused recipient, skipped the successful and unconfirmed entries, retained all four entries, and ended with three successes and one unconfirmed. All sends in this fixture used an in-memory adapter; it did not send actual Zalo messages. The fixture file was removed afterward.

Main was ready, its listener connected, its authenticated UID matched the expected account, and the existing production checkpoint still contained 250 recipients. No production checkpoint was overwritten or replayed by deployment acceptance.

## Full-suite limitation

`npm test` was started but stopped before completion after 870 passing and 12 failing top-level result lines. This is not a full-suite pass; the 134 focused tests above completed independently. The following full-suite failures were observed, without claiming independent baseline reproduction for every failure:

- `10a. anti-bot ignores standard Zalo human disappearing message TTL presets while catching short bot TTLs`
- `YouTube autodownload owns its single confirmation reaction`
- `TikTok autodownload reacts before requesting video data`
- `chat policy defaults missing flags to enabled and preserves other keys`
- `chat policy update validates booleans, writes a backup, and merges config`
- `chat policy rejects non-boolean fields and unknown bots`
- `gemini returns MISSING_DEPENDENCY without invoking its handler`
- `spamjoin retains a critical-risk registry guard without provider retries`
- `active-bot: restricts privatebot/nameserver/rs to adminLevelHigh and matches exact rs token`
- `youtube consume enforces the 30 minute limit using duration in seconds for non-admins`
- `youtube consume classifies download/upload/send/unavailable/auth/runtime/timeout errors`
- `youtube search caption explains direct number sending without quote`
