# M6a · Supporter and administrator workflows

Reviewed against the ten feature specifications. Source and local fixture evidence only. Browser journeys run through tests/placement.mjs with external traffic blocked.

| Feature | Supporter lifecycle | Operator control and permission | Evidence and follow-up |
|---|---|---|---|
| 01 Onboarding | First visit, explore, return or deep link | Match splash and dictionary in admin | onboarding.mjs, check physical touch |
| 02 Tagging | Select, correct sector, save once, owner removal | Admin can edit, dismiss reports or remove | tagging.mjs and placement.mjs, check crowded phone views |
| 03 Invitations | Private link, recipient accepts, declines or reports, sender revokes | Token and owner checks in invitations.post.ts, no dedicated report inbox | invitations.mjs, review reported invitation triage before rollout |
| 04 Sharing | Public deep link, native share, manual copy fallback | Published match and SEO fields, moderation removes pin | links.mjs, check real share sheet |
| 05 Souvenirs | Generate on demand and download | Poster text and branding, no managed archive of downloads | souvenirs.mjs, verify phone downloads |
| 06 Navigation | Map, sector lookup, clusters | Admin edits landmarks, surveyed region metadata preserved but no visual region editor | navigation.mjs, needs venue survey |
| 07 Challenges | First current revision only, one completion per browser | Admin previously round-tripped hidden configuration only | links.mjs and navigation.mjs, M6c needs ordering, drafts and drawing |
| 08 Passport | Owner links explicitly, code login, removal drops card | Private by design, no admin impersonation | passport.mjs, missing recovery action and ambiguous relink failure in M6b |
| 09 Archive | Filter published matches and follow stable slugs | Admin publishes, features and edits matches | links.mjs, same opponent fixtures |
| 10 Stories | Offer, react, report, withdraw | Admin approves, dismisses reports or removes | stories.mjs, confirm editorial process |

Release review also needs physical browsers, verified content, consent configuration and an isolated staging database. No external delivery or production mutation is part of this audit.
