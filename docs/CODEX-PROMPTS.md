# Codex task prompts

## Kickoff with implementation

Read the applicable AGENTS.md files and START-HERE.md. Execute M0 using docs/TECHNICAL-AUDIT.md and update the architecture, audit, plan and tracker with repository evidence. Then implement M1a only from docs/IMPLEMENTATION-PLAN.md. Reproduce the marker interception, add regression coverage, fix it if present and verify browse, placement and cancellation. If already fixed, fill any test gap without rewriting working code. Run available checks, update docs/PROGRESS.md and report the diff, evidence, limitations and next slice. No deployment, production writes or unrelated refactors.

## Audit only

Read applicable instructions and docs/TECHNICAL-AUDIT.md. Trace camera math, tiles, input, data writes, owner checks, routes, metadata, analytics, CI and deployment. Run safe local baseline checks. Update the audit, architecture, plan and tracker with paths, reproduction steps, risks, effort and blockers. Stop before application edits or migrations.

## Resume

Read docs/PROGRESS.md and docs/IMPLEMENTATION-PLAN.md. Select the first queued slice whose dependencies are validated. Follow its specification and acceptance tests. Implement locally, run checks, record evidence, then stop after this slice. If blocked, document the reason and complete independent verification.

## Review

Review the current diff against its slice and docs/TESTING.md. Report concrete regressions by severity with path, line and reproduction. Check gesture state, keyboard, link compatibility, privacy, retries and analytics. Do not edit files.

## Feature tasks

### [First visit](features/01-onboarding.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/01-onboarding.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Accurate self-tagging](features/02-tagging.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/02-tagging.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Achei um amigo](features/03-friend-invitations.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/03-friend-invitations.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Stable sharing destinations](features/04-sharing.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/04-sharing.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Match souvenirs](features/05-souvenirs.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/05-souvenirs.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Stadium navigation](features/06-stadium-navigation.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/06-stadium-navigation.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Desafio Tricolor](features/07-challenges.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/07-challenges.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Passaporte Tricolor](features/08-supporter-passport.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/08-supporter-passport.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Match archive](features/09-archive.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/09-archive.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

### [Histórias da arquibancada](features/10-stories.md)

Read AGENTS.md, docs/PROGRESS.md and docs/features/10-stories.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
