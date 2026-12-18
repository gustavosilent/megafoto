# SectorNav

Barra de setores da arquibancada na base da tela, com setas ‹ › e o setor atual destacado.

**Você fornece:** a lista de setores com rótulo curto (“[ LESTE ]”) e longo (“[ SETOR LESTE ]”), o setor atual marcado com `aria-current="true"`, e os manipuladores das setas.

**Use** uma vez, colada na base; o padding inferior já soma `env(safe-area-inset-bottom)`. Abaixo de 520px de largura aparecem os rótulos curtos.

- Faça: destacar só o setor atual (borda `celeste`, texto `celeste-light`).
- Faça: ao trocar de setor com movimento reduzido, pular direto ao destino.
- Não faça: mais de cinco setores visíveis; role a lista com as setas.
