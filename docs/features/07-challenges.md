# 07 · Desafio Tricolor

M5 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a remote supporter I want a reason to explore even if I was not there.

## Behavior

Configure optional match-specific hunts for approved objects such as flags. Use versioned target regions and an accessible clue. Keep rewards cosmetic.

Suggested copy — **Encontra a bandeira**

## Acceptance tests

- [ ] Outside target gives another hint. Inside completes exactly once.
- [ ] Reload restores local progress where possible. Skip restores the prior camera.
- [ ] Completion creates no attendance record and sharing is optional. Disable stale challenges after revision changes.

## Measurement

`challenge_started`, `challenge_completed`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/07-challenges.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

## M6 operator guide

Open **Admin → Jogos / Fotos → Desafios** beside a match. The administrator can also use the editor inside Editar. The current limit is 20 targets per match. A match with none has no supporter action.

1. Choose **Adicionar desafio**, give it a title, an initial clue and a fallback hint. Use a club-approved object, never a private individual.
2. Pan and zoom the tiled preview. Select two opposite corners of the object. **Usar centro** can place each corner after moving the view. The highlighted rectangle shows the hit area. Test inside and outside, or choose **Redesenhar**.
3. Leave **Publicar desafio** unchecked for a draft. Use **Subir** and **Descer** to set order. Save with **Salvar jogo no banco**. The parent match must also be published.
4. To disable, uncheck publication and save. Removing a target requires confirmation and saving. A different tile path or dimensions makes existing targets stale. Redraw for the new photo. Use a new tile path when replacing imagery of identical dimensions.

Supporters see the first unfinished target and can select another. Tap or click the photo to drop a temporary gold pin. Tap again to reposition, then choose **Confirmar pin**. Keyboard users can focus **Colocar pin no centro** first. A miss shows the hint. Pular clears the guess and restores the camera. A guess never creates an attendance record.

The server validates a published target, image revision and coordinates. Only successful completions persist, scoped to the match and owner. Each individual marker shows a trophy count and its card lists current published badges. Completing before marking presence also works in the same browser. Legacy local progress remains visible. **Validar distintivo** lets a supporter replay old completions without trusting local storage for a public badge. Reordering or editing a clue retains progress. Create a new target for a new round. Badges are cosmetic. No prize verification or persistent participation dashboard.
