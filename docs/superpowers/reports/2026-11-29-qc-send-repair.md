# QC send repair and live diagnostics — 2026-11-29

## Confirmed defects and repairs

1. The previous QC patch stopped the whole campaign after five individual 123/126/127 refusals. That skipped later recipients, including members the bot could potentially reach. QC now records those failures and proceeds to the next UID. Explicit HTTP/application 429, session loss, an ambiguous send timeout, persistence failure and manual stop retain their stop behavior. No failed or ambiguous send is automatically replayed.
2. Outside the QC request scope, `handleZaloResponse` ignored a nonzero outer `error_code` when no encrypted data was present. Some ordinary callers could consequently report success with no server ACK. The parser now surfaces those application errors in every scope, preserving the existing QC exception behavior and HTTP status.
3. Added authenticated, loopback-only `singleAttempt: true` text diagnostics to the existing runtime send endpoint. It uses the same strict send options and request policy as QC, returns the server receipt, and marks client-only receipts unconfirmed (HTTP 202, `sent: false`). Media is rejected in this diagnostic mode; ordinary endpoint calls keep their prior interface.

The legacy `delivery_blocked` checkpoint remains readable. Its report no longer presents five recipient refusals as proof that the whole account is blocked.

## Production evidence and its limits

- Historical Main checkpoint: 251 recipients, 2 successful ACKs, 249 failures. The subsequent heuristic-stop checkpoint had 5 failures and 246 untouched recipients.
- The authorized neutral test produced a real server message ID and a persisted outbound Zalo echo.
- The exact original sentence supplied by the user was then tested unchanged against the previously failing friend recipient. The QC-equivalent single-attempt path returned a successful server receipt (`msgId` present); the persisted outbound echo independently matched the exact content and destination.
- This contradicts a categorical claim that this sentence is always blocked, or that all members are unreachable. The exact provider-side reason for all historical 123 refusals is **not established**. These isolated successes do not establish delivery to all 251 members or receipt/read status on every recipient's phone.
- No full 251-member campaign was replayed as a diagnostic. Messages were not silently rewritten and no alternate transport was used to bypass a refusal.

## Verification

- New regression tests were observed failing before their respective fixes: outer application refusal outside QC scope; single-attempt route scope/ACK/provider metadata; media rejection; unconfirmed receipts; and five failed recipients followed by reachable members.
- Final QC/SDK/bridge/outbound focused run: 93 passed, 0 failed. Broader focused run including Phase 4: 97 tests, 96 passed, 1 failed. The failure is the previously documented `tests/phase-4-new-zalo-apis.test.js:217` — `new HHH Zalo APIs surface ZaloApiError when the backend reports an error`; the test expects a returned error object, whereas the API throws `ZaloApiError`. Its encrypted inner error fixture is unaffected by the outer-envelope parser change. The pre-existing failure is also listed in the 2026-11-27 QC validation report.
- Changed production files passed ESLint and `git diff --check`.
- Independent review found no outstanding actionable issue after the receipt and media diagnostic regressions were added.
- `npm test` was started and then stopped after 435 passing tests and 8 observed failures outside the QC changes; the run is incomplete and the whole-project suite is not green. Five of those failures were already listed in the 2026-11-27 baseline report. The three chat-policy failures below have not been independently baseline-reproduced in this session. All observed failures are retained here:
  - `10a. anti-bot ignores standard Zalo human disappearing message TTL presets while catching short bot TTLs`
  - `YouTube autodownload owns its single confirmation reaction`
  - `TikTok autodownload reacts before requesting video data`
  - `chat policy defaults missing flags to enabled and preserves other keys`
  - `chat policy update validates booleans, writes a backup, and merges config`
  - `chat policy rejects non-boolean fields and unknown bots`
  - `gemini returns MISSING_DEPENDENCY without invoking its handler`
  - `spamjoin retains a critical-risk registry guard without provider retries`

## Deployment

- Parser/diagnostic patch: `1c171fed76de8b3fd49eda1081cecc83467a32f8`.
- Final runtime patch: `f27149bbb80b75c09c74243ca2c602e2eeb3d0ce`, pushed to `mybot-vps/codex/locmem-recovery`.
- VPS updater returned `confirmed`; independent release symlink, source SHA-256 and updater status matched the target. Main reported listener `connected` and startup phase `ready`.
- The bridge, Main and four bots included in the updater fleet were online. An additional bot created during the session was stopped and was not changed by this work.
- A fake-API replay against the deployed campaign code exercised five refusals followed by three ACKs: completed, failed 5, success 3, unsent 0, real Zalo sends 0.
- A temporary diagnostic inspector was closed; its loopback port was verified closed.
