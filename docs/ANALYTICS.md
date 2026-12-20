# Analytics contract

Use an allowlist with event_id, schema_version, timestamp, match_id, eligible anonymous session key, entry_source and device_class. Respect consent and existing retention controls. Use internal pseudonymous referral IDs in restricted attribution storage only. Strip tokens and URL queries from logs and analytics. No names, precise positions, free text or contact data. Deduplicate retries by event ID and business outcomes by confirmed record. Never block the viewer on telemetry.

| Event | Trigger |
|---|---|
| `panorama_opened` | Match route resolved once per view |
| `panorama_ready` | First usable tiles and controls, include elapsed_ms |
| `intro_skipped` | Explicit dismissal |
| `first_interaction` | First intentional viewer action |
| `sector_selected` | Manual jump, include method |
| `zoom_threshold_reached` | First crossing of calibrated recognition scale per view |
| `tag_started` | Enter placement, assign attempt ID |
| `tag_position_selected` | Preview opened, record revision count |
| `tag_submitted` | Server confirms creation once |
| `tag_abandoned` | Explicit cancel or derived after 30 minutes idle without successful save, exclude late saves on reconciliation |
| `friend_invitation_created` | Pending invite committed once |
| `share_clicked` | Chooser or channel selected, record channel only |
| `shared_link_opened` | Visible recipient view with human interaction, deduplicate per recipient and link |
| `referred_tag_created` | Server confirms eligible attributed presence, subset of tag_submitted |
| `souvenir_generated` | First successful asset per version and format |
| `souvenir_downloaded` | Browser download initiated, no guarantee of file save |
| `challenge_started` | Optional hunt opened |
| `challenge_completed` | First successful completion per challenge |
| `passport_linked` | Ownership verified and linked |
| `return_visit` | Recognized eligible browser in later session |
| `archive_opened` | Archive visible |
| `story_opened` | Approved story opened |
| `reaction_saved` | Reaction persisted |

Validate a replayed save, canceled share, crawler request, unavailable storage and telemetry failure. See [growth metrics](GROWTH.md).

## M1b implementation

Listen locally for `megafoto:metric` CustomEvents. The adapter retains no browser identifier and sends nothing remotely. No eligible consent-backed session key is available. Event IDs are generated once per emission. The adapter has no retry queue. Attempts end on explicit exit or confirmed save. Confirmation deduplication is scoped to the mounted view. Idle reconciliation and cross-session deduplication require a future collector. Calibrate CSS pixels per source pixel before enabling `NUXT_PUBLIC_RECOGNITION_SCALE` (zero disables the threshold). Legacy GA no longer requires a consent flag (gate removed by explicit decision; no consent provider exists, so privacy/legal sign-off is the owner's responsibility). It still skips query/hash landings and `/admin`, and filters parameters.
