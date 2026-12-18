# HudReadout

Leitura de instrumento do visualizador: nível de zoom da câmera e coordenadas normalizadas.

**Você fornece:** o zoom com duas casas e “X” (“[1.00X]”) e as coordenadas com três casas e ponto decimal (“0.500, 0.250”).

**Use** num canto inferior, discreto. Rótulo em `ink-muted`, valor em `ink`.

- Faça: manter algarismos tabulares e casas fixas, para a leitura não tremer durante o arraste.
- Não faça: anunciar cada atualização a leitores de tela durante o arraste; limite `aria-live` ao fim do gesto.
