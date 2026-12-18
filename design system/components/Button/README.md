# Button

Botão de ação do HUD: primário em `celeste` para a ação central, secundário neutro para o resto.

**Você fornece:** um `<button type="button">` com o rótulo em caixa-alta, verbo no infinitivo (“MARCAR MINHA PRESENÇA”, “BUSCAR TORCEDOR”), e a classe `.g3-btn--primary` quando for a ação principal.

**Use** o primário no máximo uma vez por tela: é “MARCAR MINHA PRESENÇA”. Altura mínima `tap-target`.

- Faça: rótulo sobre `celeste` em `on-celeste` (já no CSS), nunca branco.
- Faça: deixar o foco visível (`focus-ring`); `.is-focus` só existe para documentar o estado.
- Não faça: dois primários lado a lado, ou ícone sem texto.
