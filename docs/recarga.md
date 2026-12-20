# Recarga e dano por distância

Pedido pela pessoa em 2026-12-19: recarga nas armas, com os barulhos certos, e tiro que enfraquece com a distância, principalmente na SMG, que "spama muito". Os números abaixo foram propostos por Claude e são ponto de partida.

## Recarga

| Arma | Pente | Tempo |
| --- | --- | --- |
| Fuzil | 30 | 2 s |
| SMG | 35 | 1,6 s |
| Shotgun | 7 | 0,42 s por cartucho, e mais 0,35 s do ferrolho |

- Começa sozinha no pente vazio, ou com **R** (liberado por ela). A munição é infinita.
- **Clique no meio:** se ainda havia bala, larga a recarga e atira. Na shotgun, atira com os cartuchos que já entraram.
- **Trocar de arma** larga a recarga. Cada arma guarda as suas balas, e nascer enche todas.
- **Arma dourada** continua igual: não enche o pente, e todo o dourado cabe em um pente.
- **Bots** também param para recarregar, a cada 30 tiros.
- **Na tela:** balas no canto, em cima da lista de armas, e barrinha em cima da mira enquanto recarrega.
- **Animação:** a mão esquerda tira o pente, vai ao bolso, encaixa outro e puxa o ferrolho. Gato e cachorro pendurados no fio estão com essa mão ocupada: o pente cai e o novo sobe sozinho.
- **Servidor:** recusa tiro de quem não deu tempo de recarregar, com folga para a internet.

## Dano por distância

Segundos para derrubar uma pessoa de vida cheia, acertando tudo, sem contar a recarga:

| Distância | Fuzil | SMG |
| --- | --- | --- |
| até 25 m | 1,4 | 1,4 |
| 45 m | 1,4 | 2,1 (não cabe em um pente) |
| 70 m | 1,4 | 3,5 |
| 100 m | 1,4 | 5,7 |
| 180 m | 2,1 | mais de 10 |

A SMG não passa de 220 m. A dourada multiplica estes valores, como antes.

## Shotgun semiautomática

Pedida em 2026-12-19, "tipo uma semi auto 12 do CS", que é a XM1014. Antes ela dava um tiro a cada 0,85 s e derrubava com um só até 17 m. Agora atira a cada 0,4 s, também com o botão apertado, com 9 balas por tiro:

| Distância | Tiros em cheio para derrubar | Tempo |
| --- | --- | --- |
| até 14 m | 2 | 0,4 s |
| 22 m | 3 | 0,8 s |
| 35 m | 5 | 1,6 s |
| 50 m | 8 (não cabe em um pente) | 2,8 s |

- **Dourada:** derruba com um tiro até uns 14 m, e continua valendo por dois tiros.
- **Círculo da mira:** enche quando um tiro em cheio derruba a pessoa com a vida que ela tem. Antes contava sempre a vida cheia, e quase não acenderia mais.
- **Recarga:** no fim, a mão puxa o ferrolho em vez da bomba. O som é o ferrolho pesado que já tinha sido gerado para o fuzil (opção D na página).

## Onde ajustar

- Pente, tempo, cartucho e tabela de dano: `GUNS`, em `src/sim/combat.ts`.
- Momento de cada barulho: `RECARGA`, em `src/sim/recarga.ts`.
- Volumes: `GRAVADOS`, em `src/audio.ts`.
- Testes: `tests/recarga.test.ts`.

## O que só a pessoa consegue julgar

- Os sons, em `docs/sons-recarga/ouvir.html`. No jogo está a opção A de todos, provisória.
- Se 2 s e 1,6 s cansam ou estão bons, e se o pente acaba cedo demais.
- Se a SMG ficou fraca demais na distância em que se briga, uns 40 m.
- Se confunde a barrinha da recarga, em cima da mira, com a do dash, embaixo.
