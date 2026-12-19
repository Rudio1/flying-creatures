# Correntes de ar

**Estado em 2026-12-19:** prontas. Falta a pessoa dona do projeto jogar e dizer se a força e o som agradam.

Colunas de vento em alguns telhados e na rua que jogam o bicho para cima e criam rotas no mapa. Valem igual para os quatro bichos, para os bots e online.

## Como funcionam

- **Onde:** 22 colunas em `city.drafts`, 12 em telhados e 10 na rua (cruzamentos e vãos no meio dos quarteirões). Os ajustes ficam em `DRAFT`, no `src/sim/city.ts`. O sorteio é próprio e roda com a cidade pronta, então a planta não muda.
- **Subida:** até 30 m/s. No último quarto da coluna o vento enfraquece, para sair em arco. Parado numa corrente de telhado, o bicho chega a uns 50 m acima dele. Os números ficam em `T` (`draftSpeed`, `draftAccel`, `draftFade`, `draftDive`), no `src/sim/player.ts`.
- **Avanço:** o vento só mexe na vertical. Quem cruza rápido ganha só um empurrão, quem fica dentro sobe até o topo.
- **Shift:** o vento cai para um quinto, e dá para descer pela coluna ou deslizar por cima da saída.
- **Pulo duplo:** volta ao entrar e ao sair.
- **Teia e parede:** o vento não age em quem está preso.
- **Parado sem apertar nada:** o bicho fica subindo e descendo no topo da coluna.
- **Bots:** sentem o vento ao imaginar o futuro, mas não procuram as correntes de propósito. Usam quando ela está no caminho.
- **Rede:** a posição já viajava. O evento `corrente` (código 8) só avisa os outros para mostrarem a pose.
- **Visual:** `src/render/drafts.ts`, duas chamadas de desenho para todas as colunas, com o movimento feito na placa de vídeo. A pose é `lift`, em `character.ts`.
- **Som:** `gust` em `audio.ts`, um sopro de meio segundo só na entrada, gerado na hora. Nada fica tocando.

## Conferido

- [x] As correntes não mudam a planta da cidade (o teste compara com o resultado guardado). Depois disso, só a torre do centro foi baixada, de propósito, e ela não recebe corrente no telhado.
- [x] Parado em cima da saída, o bicho decola e passa do telhado. Os quatro, e em todas as 22 colunas.
- [x] Atravessar em velocidade mantém quase toda a velocidade horizontal (mais de 97% no teste).
- [x] Shift permite descer pela coluna.
- [x] Repetir a coluna várias vezes não cria velocidade infinita.
- [x] Nenhuma coluna dentro de prédio, e ninguém nasce dentro de uma.
- [x] Bots cruzam a cidade sem ficar presos.
- [x] Conferido no navegador por fotos, de dia e de noite, com os quatro bichos e entrando na sala.
- [x] `tsc`, testes e build passam.
- [ ] Sensação do movimento e som: só a pessoa consegue julgar.

Os testes ficam em `tests/correntes.test.ts`.
