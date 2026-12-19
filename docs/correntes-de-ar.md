# Próxima tarefa: correntes de ar

**Estado em 2026-12-19:** escolhida, ainda não começada. Nenhum código dela existe.

## O pedido

Saídas de vento em alguns telhados e entre prédios, que jogam o bicho para cima e criam rotas no mapa. Das mecânicas apresentadas, **só esta** foi escolhida.

O resto deste arquivo é proposta de quem escreveu o plano, não exigência. Os números são ponto de partida e não foram testados.

## Como deve parecer

- Entrou na coluna de vento, sobe rápido e sai por cima com velocidade para emendar uma teia ou um mergulho.
- A velocidade para a frente continua. O vento só mexe na vertical, e as teclas seguem virando.
- Dá para ver de longe, de dia e de noite, sem parecer parede.
- Vale igual para os quatro bichos, para os bots e para quem está online.

## Proposta

**Onde (`src/sim/city.ts`)**
- Novo campo em `City`, por exemplo `drafts: { x, z, y0, y1, r }[]`. Não usar o nome `wind`: já existe a classe `Wind` em `src/render/fx.ts`, que são os riscos de velocidade.
- Sortear com um `rng` **próprio**, depois que a cidade estiver pronta, para a planta não mudar.
- Cerca de 12 em telhados: prédio entre 25 e 90 m, no topo de verdade (sem outra caixa em cima), longe das placas de `roofs` e fora do centro do telhado, porque `roof()` em `server/room.ts` faz as pessoas nascerem no centro. Sobe uns 35 m.
- Cerca de 10 no nível da rua: cruzamentos ou vãos entre prédios, do chão até perto do topo dos vizinhos. São a saída de quem caiu. Entre prédios do mesmo quarteirão o vão tem só uns 5 a 7 m, e as ruas têm 22 m.
- Topo no máximo a 150 m, porque os bots evitam passar disso. Raio de 3 a 4 m. Espalhar com distância mínima. Conferir que nenhuma coluna atravessa prédio.
- Há carros andando nas ruas (só visual, em `town.ts`).

**Física (`src/sim/player.ts`)**
- Números novos em `T`: velocidade de subida por volta de 30 m/s e aceleração por volta de 70, já descontando a gravidade de 26. Puxar a velocidade vertical até o alvo, em vez de somar sem limite.
- Perder força no último quarto da coluna, para sair num arco e não num corte.
- Agir em `ar` e `chao`. Não agir em `teia`, para não brigar com a corda, nem em `parede`.
- Segurando Shift (mergulho), o vento fica bem mais fraco, para dar para cruzar para baixo.
- Entrar devolve o pulo duplo (`airJump = true`).

**Armadilhas do código atual**
- No modo `chao`, `vel.y` vira -2 a cada passo e o `collide` gruda de novo no chão. Para decolar, passar para `ar` e subir um pouco a posição, como já faz o trecho do obstáculo baixo (`pos.y += 0.02`).
- Colocar `p.rising = false` ao entrar. Senão, soltar o espaço corta a subida pela metade (`vel.y *= 0.55`).
- Uma queda rápida dentro da coluna precisa frear e virar subida sem tranco.
- Cada subida devolve altura, e altura vira velocidade no mergulho. Conferir que repetir a coluna não passa dos limites (`T.top`, `T.diveMax`).

**Bots (`src/sim/bot.ts`)**
- Como eles simulam com `stepPlayer`, já sentem o vento ao imaginar o futuro. Conferir se não ficam presos subindo e descendo na mesma coluna.

**Rede**
- A posição já viaja, então o movimento não exige mudança no protocolo.
- Só se os outros precisarem ver uma animação ou ouvir um som ao entrar: novo evento em `MoveEvent` e código novo (8 ou mais) em `eventCode` e `eventFrom`, em `src/net/protocol.ts`.

**Visual e som**
- Riscos claros subindo em espiral, uma grade ou ventilador na base e folhas ou papéis levados para cima. Desenhar tudo com `InstancedMesh`, uma chamada para todas as colunas. Base de comparação, medida no menu: 78 chamadas de desenho e cerca de 1,5 ms de CPU por quadro.
- Reaproveitar `Bits` para o estouro na entrada. Conferir `setTime` em `town.ts` para a noite.
- Som curto só na entrada, gerado em `audio.ts`, sem chiado constante.
- Pose de subida em `character.ts`: braços abertos, roupa e rabo para cima.
- Uma linha nova nos comandos do `index.html`.

## Pronto quando

- [ ] A planta da cidade é idêntica à de antes (comparar `boxes` num teste).
- [ ] Parado em cima da saída, o bicho decola e passa do telhado. Testar os quatro.
- [ ] Atravessar em velocidade mantém quase toda a velocidade horizontal.
- [ ] Shift permite descer pela coluna.
- [ ] Repetir a coluna várias vezes não cria velocidade infinita.
- [ ] Nenhuma coluna dentro de prédio, e ninguém nasce dentro de uma.
- [ ] Bots cruzam a cidade sem ficar presos (`tests/bot.test.ts` e `tests/bichos.test.ts` continuam passando).
- [ ] Conferido no navegador por fotos, de dia e de noite, com os quatro bichos e entrando na sala.
- [ ] `tsc`, testes e build passam, `LEIAME.md` e este arquivo atualizados, commit feito. Perguntar antes de enviar.
