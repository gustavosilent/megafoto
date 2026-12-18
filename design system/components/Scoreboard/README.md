# Scoreboard

Placar compacto do jogo fotografado: siglas, gols e o minuto do clique.

**Você fornece:** sigla de três letras de cada time (mandante à esquerda), os gols e o minuto no formato “[ 78' ]”, mais um `aria-label` por extenso (“Grêmio 1, Palmeiras 2, 78 minutos”), porque leitores de tela não leem bem siglas e “×”.

**Use** num canto superior do HUD, junto do `LiveBadge`.

- Faça: usar “×” (U+00D7), nunca a letra x.
- Faça: manter siglas e gols em `ink`; o minuto em `ink-muted`.
- Não faça: colorir times com cores de clube; o placar é neutro.
- Não faça: abreviar o minuto ou tirar os colchetes.
