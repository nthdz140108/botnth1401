# QC 250 send refusals — investigation 2026-11-29

## Observed production failure

The Main checkpoint on deployed runtime `faaa55aad434499e837271057840b97313de977a` contains 250 attempted recipients, 0 ACK successes, 250 failures and error code 123 for every recipient. The hidden scan reports 251 enumerated members, `source: getgi/v2`, `detailedComplete` verification via the shared loader, and no pagination error; the bot's own UID is excluded from the 250 send candidates.

This is a send failure after roster retrieval, not evidence that the hidden branch returned only admins. The original source is a plain 29-character `webchat` string. Its text, recipient identities, names and credentials are omitted from this report.

## Controlled live evidence

Probes were restricted to the previously approved diagnostic recipient from that failed campaign. Each probe had a durable attempt marker to avoid accidental replay; SDK single-attempt scopes were used where available. No full campaign was replayed.

The following produced explicit Zalo application refusal 123 rather than a server message ID:

- The actual prepared QC text inside the live workload broker and campaign runner, restricted to one diagnostic recipient.
- The same original text through the direct single-attempt runtime send endpoint.
- A neutral diagnostic sentence through that same endpoint.
- The native forwarding method.
- An A/B control replacing the runtime cookie header with the canonical stored header.
- The original text after restarting Main and creating a fresh native login session with the same account credentials.
- Raw equivalent SMS requests using API version 671 and current Zalo Web version 698.
- The upstream `zca-js@2.4.0` sender with a separate per-instance context, real CookieJar, version 698 and the existing authenticated live session. Its group read authenticated successfully; its private send still received 123.

A separate fresh-login trial of the upstream SDK failed at login. That trial does not establish how a separately authenticated official client would behave, and is not counted as a successful upstream session comparison. Main was restored and verified ready after that trial.

Profile lookup for the diagnostic recipient returned an exact matching canonical userId and flags `isFr: 1`, `isBlocked: 0`, `isActive: 1`, `isValid: 1`. These are the provider's returned flags; they do not prove every recipient-side privacy state.

The native API key, login key, logged-in UID, IMEI and user agent matched the expected running Main context. Its default message TTL was zero.

## Conclusions and unresolved cause

Zalo is explicitly rejecting these private-send requests for the tested authenticated session, independently of QC's roster logic, workload scheduling and several local send implementations. No tested local change restored a server ACK. The exact provider condition remains unresolved: this evidence does not conclusively distinguish temporary sender restrictions, recipient policy, encryption compatibility or another provider condition.

The upstream maintainer discussion [issue 336](https://github.com/RFS-ADRENO/zca-js/issues/336) attributes a similar intermittent failure to rate limiting. This is a relevant hypothesis, not account-specific confirmation. [Issue 328](https://github.com/RFS-ADRENO/zca-js/issues/328) also contains an unconfirmed encryption-compatibility hypothesis. Neither establishes the cause for this account.

Additional observations are not promoted to causal fixes:

- The native cookie merger allows Set-Cookie attributes to enter the request Cookie header, but the clean-header control did not restore this send.
- The native SDK pins version 671 while the current public Web bundle advertises 698. Version drift is compatibility debt, but the version-698 controls did not restore this send.

No new runtime patch, sender-account rotation, message rewriting, alternate-transport workaround or automatic retry loop was shipped on the strength of these hypotheses. Delivery remains unresolved. The preceding hidden-roster repair remains deployed; it must not be presented as a repair for these 250 server refusals.

## Operational verification and cleanup

Main was restarted only for the controlled session comparison and restoration; persisted campaign data and child-account configuration were retained. The temporary upstream SDK was installed under an isolated `/tmp` directory with install scripts disabled, never into production `node_modules`. Temporary credential material and debugging helpers were removed, and the diagnostic inspector was verified closed. Existing redacted attempt results are retained privately on the VPS.

No production source changed in this investigation, so no new regression-test success or software-fix completion is claimed.

## Follow-up: live delivery recovered without a runtime change

Later on 2026-11-29, the same Main process (PID 731019), release `faaa55aad434499e837271057840b97313de977a`, account and approved diagnostic recipient produced server ACKs again:

- The strict single-attempt runtime endpoint sent the same neutral diagnostic sentence, returning server message ID `8543183555341`. A persisted outgoing `webchat` echo matched both the sender and recipient.
- The real `prepareQcContent` and `runQcCampaign` sent the original 29-character campaign text, returning server message ID `8543187010623`. The isolated campaign reported completed, one recipient, one success, zero failures and zero unconfirmed. Its roster adapter intentionally contained only the approved diagnostic recipient and the bot itself; origin notifications were captured locally. This does not validate the full hidden-group campaign or the workload broker.

The first runner probe stopped at a source-data guard before preparing or sending content; its result is not counted as a delivery attempt. The follow-up used the already recorded original campaign text. The inspector was verified closed afterward. Main remained ready with its listener connected, without a restart or source change.

This changes the observed status from consistently refused to a successful bounded live test. Recovery in the unchanged process shows that the refusal depends on changing provider/session conditions; it does not identify the exact restriction, quota, duration or recipient-side condition. A 250-person campaign has not been replayed, and a permanent software repair must not be inferred from these two ACKs. No pacing, retry, protocol or cookie patch is justified by this observation alone.

Fresh focused verification: `node --test tests/qc-campaign.test.js tests/qc-content.test.js tests/qc-strict-send.test.js` completed with 69 passes and zero failures. No runtime source changed in this follow-up.
