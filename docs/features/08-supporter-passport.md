# 08 · Passaporte Tricolor

M5 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a returning supporter I want my verified memories in one collection.

## Behavior

Offer optional account linking after a saved tag. Bind only verified ownership. Show private chronological cards, separate matches from visits and derive achievements from eligible presences.

Suggested copy — **Guardar minhas memórias**

## Acceptance tests

- [ ] Two tags for one match count once. First and fifth distinct matches unlock the expected achievements.
- [ ] A public tag ID or shared link cannot claim ownership. Guest tagging remains possible.
- [ ] Removing a tag updates the collection and badges. Empty, offline and signed-out views remain usable.

## Measurement

`passport_linked`, `return_visit`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/08-supporter-passport.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

## Carimbos e acesso

Each published match appears once. A stamp opens the match slug with the verified tag ID. Device-only stamps come from the owner cookie. They remain on this device when the separate passport session signs out. Linked stamps are portable. Public URLs grant neither ownership nor access to another person's other games.

Choose **Criar passaporte e guardar** once, then **Guardar este jogo** on other stamps. Use **Salvar acesso → Baixar chave** to keep a private text file. On another browser, choose **Recuperar meu acesso → Abrir arquivo da chave**. The browser reads the code locally, then submits it through the existing login path. Old codes work via **Entrar com código antigo**. Keep the file private like a password.

If the original key is unavailable, the owner can still open their stamps on the original device. **Recuperar este carimbo → Mover carimbo** explicitly transfers only that verified pin to the current or a new passport. The old passport loses that stamp. An empty passport has no remaining credential record. Supporters with no session, key or device ownership cannot restore a collection.
