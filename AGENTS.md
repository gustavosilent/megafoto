# Grêmio 360° engineering guidance

Apply alongside existing repository instructions. Preserve local conventions, user edits, current public links, production data and the photographic experience. Read docs/PROGRESS.md and the selected work item before editing. Treat architecture proposals as hypotheses until traced in source.

- Inspect package scripts, runtime pins, lockfiles, CI and scoped instructions first. Use the existing package manager, libraries and test patterns. Keep changes isolated. Explain any new dependency.
- Use existing types and validation boundaries. Keep camera math separate from rendering. Avoid per-frame application state writes and full panorama downloads. Preserve touch, keyboard and reduced motion.
- Use regional PT-BR for UI. No automatic external messages, public claims about another person, or analytics containing names, free text, precise coordinates or secret URLs.
- Work locally with fixtures. Do not deploy, touch production records, send real invitations or run destructive migrations. Document rollout, backfill and rollback for schema changes.
- For each slice reproduce the problem, add regression coverage, implement, run targeted and repository checks, inspect the diff and update docs/PROGRESS.md. Report exact commands, failures, skipped checks and residual risk. Never claim a device test from emulation.
- Follow the selected task boundary. Audit-only prompts stop after evidence. The kickoff prompt explicitly chains audit and implementation.
