# Toggle

Chip liga/desliga para camadas do visualizador, como PINS (marcações dos torcedores) e FOCO.

**Você fornece:** um `<button type="button">` com `aria-pressed="true|false"` e uma palavra em caixa-alta.

**Use** em grupo, para opções independentes de visualização. Altura `control-sm`.

- Faça: mudar o estado só por `aria-pressed`; o quadrado indicador e a cor mudam juntos (diferença de luminosidade, não só de matiz).
- Não faça: usar para navegação ou escolha exclusiva (para setores, use `SectorNav`).
