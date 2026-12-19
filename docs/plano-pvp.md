# Plano do PVP

**Estado em 2026-12-19:** plano **fechado** pela pessoa, com vinte e quatro coisas em quatro fases. **As quatro fases estão implementadas**, e a 4 espera ela dizer o que achou. Os sons foram escolhidos e a obra fica.

As decisões e as citações são dela. Os números e detalhes que ela não comentou foram propostos por Claude e valem como ponto de partida: ajustar depois que ela jogar.

## Fase 4: o que foi feito e o que falta julgar

Trem, deslizar no trilho, guindaste, prédio em obra e os replays do telão estão no jogo. Testes em `tests/trem.test.ts` e `tests/replay.test.ts`. Tudo foi modelado por código, no estilo da cidade, sem Tripo.

**Como ficou, onde o plano deixava em aberto:**

- **Trem:** o "Expresso Bigode", com cara de gato, quatro vagões e rabo na traseira. Anda entre 19 e 31 m/s: mais rápido na reta, mais devagar na curva. De noite, os olhos são os faróis, e eles continuam acesos no apagão.
- **Conflito com as correntes de ar:** nenhuma ficou no caminho do trem, e há teste para isso.
- **Atropelar:** sem dano. Só conta para quem está na frente dele. Encostar de lado ou entrar por trás não arremessa.
- **Buzina:** toca uns 3 segundos antes, para quem está na linha do trem. Se outra pessoa estiver na linha, quem está por perto ouve mais baixo.
- **Deslizar e alcançar o trem por trás:** o bicho salta sozinho para o teto dele. De frente, é arremessado.
- **Guindaste:** o fio gruda no braço e no caixote pendurado.
- **Obra:** três lajes, a 22, 44 e 66 m, vão central de 14 m e nenhuma parede. Era um teste, e a pessoa decidiu que **fica** (2026-12-19). O `obra = false` de `makeCity` (`src/sim/city.ts`) continua existindo só para os testes compararem com a planta original.
- **Replay:** uns 6 segundos, com câmera lenta e aproximação na hora da derrubada. Cada tela mostra o que ela mesma viu. Quando não viu o bastante, aparece o quadro com os rostos, como antes.
- **Custo do replay:** uns 3,6 ms a mais em um de cada quatro quadros, e só com o telão à vista. Medido no computador da pessoa, em 2026-12-19.

**O que só a pessoa consegue julgar:**

- Se o trem, de longe e de perto, cansa o ouvido, por tocar quase sempre.
- Se a buzina avisa a tempo, e se ser arremessado é divertido ou irrita.
- Se o trilho está rápido o bastante, e se é fácil entrar e sair dele.
- Se o guindaste lança com força suficiente.
- Se os modelos agradam.

**Sons:** gerados no ElevenLabs e escolhidos de ouvido por ela em 2026-12-19, em `docs/sons-fase-4/ouvir.html`: trem de perto B, trem de longe B, buzina B, motor do guindaste A, rangido A, deslizando no trilho B e entrou no trilho B.

## Fase 3: o que foi feito e o que falta julgar

A cidade sente a bala, apagar a luz, apagão, tempestade, raio no telhado e a primeira parte do telão estão no jogo. Testes em `tests/noite.test.ts` e `tests/cidade-viva.test.ts`.

**Como ficou, onde o plano deixava em aberto:**

- **Escuro:** vale quando o poste apagado está a menos de 22 m e nenhum aceso clareia o lugar, até 8 m de altura. Nome e vida dos outros ficam inteiros até 18 m e somem de vez a 30 m.
- **Trombada no poste:** apaga a partir de 16 m/s (58 km/h).
- **Gerador:** tem a mesma vida de um bicho, uns 15 tiros de fuzil. Por isso, a shotgun de perto estoura com um tiro só. São quatro prédios em rodízio, e uma luz que vai do verde ao vermelho. Um raiozinho da mesma cor aparece através dos prédios, a partir de uns 22 m, enquanto ele estiver inteiro: a pessoa não achava o gerador e aprovou isso em 2026-12-19. Sem ele, a luz só aparecia de uns 15% dos lugares a 40 m de altura.
- **Apagão:** a onda sai do gerador e chega à cidade inteira em cerca de 1 segundo. A volta é igual.
- **Raio:** conta como parado no telhado a partir de 10 m de altura. Depois de um raio, a pessoa tem uns segundos antes de poder levar outro. Na lista, aparece "Um raio derrubou fulano". Bots também levam.
- **Relâmpago:** um clarão só. A opção "Relâmpagos mais fracos", no menu, baixa para menos de um terço.
- **Trovão:** abafa as armas por cerca de 1 segundo. Os avisos de perigo continuam no volume deles.
- **Telão:** a derrubada aparece 4 segundos depois. Derrubada entre dois bots não entra, como na lista do canto.

**O que só a pessoa consegue julgar:**

- Se a chuva incomoda, por ser constante, e se o zumbido do gerador cansa.
- Se vidro e parede quebrando poluem o tiroteio, na tela e no som.
- Se a rua apagada esconde bem, ou se ficou escuro demais ou de menos.
- Se o gerador é fácil ou difícil de achar, e se deve aguentar mais de um tiro de shotgun.
- Se o arrepio avisa a tempo, e se metade da vida é justo.
- Se o clarão incomoda, mesmo sendo um só.

**Sons escolhidos por ela de ouvido (2026-12-19):** vidro C, tijolo A, reboco B, madeira A, metal B, poste apagando A, chuva A, trovões 1 B, 2 A e 3 B, arrepio B, raio C, zumbido do gerador A, gerador estourando B, energia morrendo B e energia voltando B. As outras opções continuam em `docs/sons-fase-3/opcoes`.

## Fase 2: o que foi feito e o que falta julgar

Dash, nascer voando e arma dourada estão no jogo. Testes em `tests/dash.test.ts` e `tests/ouro.test.ts`.

**Como ficou, onde o plano deixava em aberto:**

- **Dash no vão:** quem aperta perto de um vão é guiado para o meio dele, com até 2,5 m de erro. Nos testes, 98% das entradas deram certo, mesmo com a mira torta.
- **Dash para trás:** sai com metade da velocidade. Para os lados, guarda toda. Parado, sai com 11 m/s, como o pulo duplo.
- **Dash recarregando:** Espaço com A, D ou S dá o pulo duplo de sempre, se ele ainda estiver disponível.
- **Volta completa:** precisa dar a volta inteira no mesmo fio e passar por cima do ponto preso.
- **Rasante:** pés a menos de 6 m do chão ou do telhado, a 34 m/s (122 km/h) ou mais, por 15 m. Para valer outro, precisa subir a 14 m antes.
- **Parado:** 1 segundo sem sair de um círculo de 2,5 m. Andar em círculo pequeno não engana.
- **Trocar de arma** leva junto o que sobrou: metade do fuzil vira metade da SMG.
- **Na tela:** anel dourado em volta da mira, que é o que resta, e barrinha embaixo dela enquanto o dash recarrega.
- **Nascer:** cai de 80 m, sempre por cima de uma rua, e pousa em menos de 2 s se não apertar nada. A proteção ficou em 2 s.
- **Acerto que sobe:** passou de 24 para 30 degraus, porque agora são mais tiros até derrubar, e começa um pouco mais grave.

**O que só a pessoa consegue julgar:**

- Se o dash ficou "clean", sem tranco, e se 10 m e 3 s estão bons.
- Se a ajuda para entrar no vão parece natural ou puxa demais.
- Se a arma dourada acende vezes demais ou de menos, e se o tiro normal ficou fraco.
- Se o rasante está fácil ou difícil.
- Se nascer caindo do céu confunde, e se 80 m é alto que chegue.
- Se o brilho de cada tiro dourado cansa, por repetir.

**Sons escolhidos por ela de ouvido (2026-12-19):** dash do gato A, do cachorro A, do sapo B e do rato A, arma dourada acendeu A, apagou C, brilho do tiro dourado A e descida B. As outras opções continuam em `docs/sons-fase-2/opcoes`.

## Fase 1: o que foi feito e o que falta julgar

Os onze itens estão no jogo. As regras e os números ficam em `src/briga.ts`, com testes em `tests/briga.test.ts`, e os volumes em `GRAVADOS` e `ECO`, em `src/audio.ts`.

**Como ficou, onde o plano deixava em aberto:**

- **Acerto que sobe:** 24 degraus em duas oitavas e pouco. O fuzil pisa numa escala de cinco notas, e a SMG usa também as de passagem, para nunca repetir nota. Na shotgun, a folga sem acertar é de 1,3 s, porque ela leva 0,85 s entre tiros. O Pombão toca sempre a mesma nota, senão ficaria no topo o tempo todo.
- **Bala raspando:** se a mesma pessoa acertou há menos de 0,25 s, só o arco avisa. Entre dois zunidos do mesmo atirador passam pelo menos 0,35 s.
- **Passou voando:** o som começa até 0,35 s antes, para o mais forte cair no ponto mais perto. Só toca de novo depois de a pessoa se afastar 17 m.
- **Rastro:** a pessoa também vê o próprio rastro. As gotas descem devagar, para dar para seguir no ar.
- **Coração:** de 1,35 s entre batidas, com 30 de vida, a 0,85 s, quase sem vida.
- **Olhar para trás:** enquanto segura, o mouse mexe só na câmera e o rumo do bicho não muda. A câmera olha quase reto, e não para o céu de quem estava subindo.
- **Mira que avisa:** com o dano de hoje, uns 22 m para gente e 31 m para bot. Só avisa se as nove balas cabem no alvo, e conta com a pessoa se afastando. Não avisa em quem acabou de nascer, que ainda está protegido.
- **Barulho da briga:** entre 60 e 90 m, o tiro dos outros ficou um pouco mais alto que antes, para emendar com o de longe sem degrau.
- **Direção:** arco, risco e lado do som acompanham a câmera.

**Sons escolhidos por ela de ouvido (2026-12-19):** passou voando A3, acerto que sobe C, fim da subida C, bala raspando B1, coração C e fio que canta B. Whoosh e zunido têm uma gravação só, e o código varia um pouco a altura. As outras opções continuam em `docs/sons-fase-1/opcoes`.

**Falta a pessoa julgar, jogando:**

- Volume de cada aviso no meio do tiroteio, principalmente o whoosh.
- Se a subida do acerto agrada ou cansa.
- Se o coração e o fio incomodam, por se repetirem.
- Se o eco está forte ou fraco, e se o som abafado da vida baixa atrapalha.
- Se confunde olhar para trás com A e D valendo pelo rumo do bicho.
- Tamanho das gotas, dos arcos e do risco branco.

## O que guia as escolhas

- O jogo é PVP intenso: a pessoa entra, joga alguns minutos brigando e fazendo manobra.
- **Quem se mexe leva vantagem sobre quem fica parado.** É a regra que a pessoa escolheu.
- Hoje acontece o contrário: o fuzil não abre a mira e dá o mesmo dano até 340 m, e levar tiro no ar freia o bicho (`KNOCK`, em `src/sim/player.ts`), mas no chão não.

## Ordem

A pessoa joga e opina no fim de cada fase. **Não começar a próxima sem ela mandar.**

1. **Sentir a briga:** de onde veio o tiro, acerto que sobe de tom, bala raspando, passou voando, vida em número e rastro, coração, olhar para trás, mira que avisa, barulho da briga, eco nos vãos e fio que canta. A mira que avisa usa a distância de hoje até a arma dourada chegar.
2. **Manobra vira vantagem:** dash, nascer voando e arma dourada, nessa ordem.
3. **Cidade viva:** a cidade sente a bala, apagar a luz, apagão, tempestade, raio no telhado e a primeira parte do telão.
4. **Coisas que se mexem:** trem, deslizar no trilho, guindaste, teste do prédio em obra e os replays do telão.

## Arma dourada (escolhida)

Fazer manobra deixa a arma dourada, e os próximos tiros ficam mais fortes. O tiro normal enfraquece, para o dourado não ficar roubado.

### Força

Tempo para derrubar uma pessoa de vida cheia acertando tudo. Tabela corrigida e aprovada pela pessoa:

| Arma | Hoje | Normal | Dourada |
| --- | --- | --- | --- |
| Fuzil | 1,1 s | 1,4 s | 1 s |
| SMG | 1,1 s | 1,4 s | 0,9 s |
| Shotgun, com 1 tiro | até 22 m | até 17 m | até 28 m |

Dano por bala que dá esses tempos, com 12 de vida:

| Arma | Hoje | Normal | Dourada |
| --- | --- | --- | --- |
| Fuzil | 1 | 0,8 (15 tiros) | 1,15 (11 tiros) |
| SMG | 0,65 | 0,52 (24 tiros) | 0,78 (16 tiros) |
| Shotgun | tabela `damage` | tabela x 0,8 | tabela x 1,25 |

### Regras

- **O que acende:** só manobra, e não qualquer movimento, senão todo mundo fica dourado o tempo todo. Valem volta completa, pulo de parede, toldo e rasante em alta velocidade. Corrente de ar sozinha não vale, porque dá para ficar parado dentro dela.
- **Quanto dura:** uns 2 segundos de tiro (fuzil 20 balas, SMG 33, shotgun 2 tiros). Outra manobra enche de novo, sem acumular.
- **O que apaga:** gastar os tiros, ficar parado por 1 segundo ou ser derrubado.
- **Todo mundo vê:** a arma brilha na mão de quem está dourado, e o tiro dele também é dourado.
- **Bots:** não ganham arma dourada. O tiro deles enfraquece 20% junto com o das pessoas: hoje cada acerto de bot vale 1, igual a uma bala de fuzil, e sem isso eles ficariam mais fortes que o tiro normal. No código, é o `1` fixo de `this.hurt(f, prey, 1)`, em `server/room.ts`.
- **Pombo comum:** continua caindo com 4 tiros de fuzil normal, o número que a pessoa aprovou. Com o dano normal de 0,8 iria para 5, e ela já achou 5 demais, então a vida dele (`POMBO.hp`, em `src/sim/pombos.ts`) precisa baixar 20% junto. O Pombão também, para não demorar mais que hoje.
- **Junto com ela:** quem está dourado não perde velocidade ao levar tiro.

### Onde mexe

- `src/sim/combat.ts`: dano normal e dourado em `GUNS` e `damageAt`, e a vida do pombo em `POMBO`, no `src/sim/pombos.ts`.
- `src/sim/player.ts`: reconhecer a volta completa (somar o ângulo em volta do ponto preso, em `swing`) e o rasante. Pulo de parede e toldo já são eventos. Não muda nenhum número do movimento.
- `src/net/protocol.ts`: avisar quem está dourado. O campo de sinais da pose ainda tem dois bits livres.
- `server/room.ts`: o servidor decide o dano, então ele precisa conferir a manobra e contar os tiros dourados. Aceitar só a palavra do navegador abriria trapaça.
- `src/render` e `src/audio.ts`: brilho na arma, cor do tiro e som de quando acende (ver "Sons").

### Como saber que deu certo

- Testes: tempos da tabela, pombo em 4 tiros de fuzil normal, dourado que apaga parado, manobra repetida que não acumula e servidor que recusa dourado sem manobra.
- Jogando: só a pessoa consegue dizer se a força e a sensação ficaram boas.

## Dash (escolhido)

**Problema, nas palavras dela:** com um cara rápido atrás, não existe jeito de esquivar. Segurando D, o bicho dá um dash para a direita, com animação própria, e muda de posição.

### Como funciona

- **Comando:** no ar, Espaço com A, D ou S apertado. Só Espaço, ou Espaço com W, continua sendo o pulo duplo de hoje. Não entra tecla nova, e a mão não sai do lugar.
- **Direção:** vale para onde a câmera olha. Só D vai reto para a direita, W com D sai na diagonal, e S freia e joga para trás, para o perseguidor passar direto.
- **Tamanho:** uns 10 m em 0,25 s. A rua tem 22 m de largura, e a cidade tem 137 vãos entre prédios, de 5,5 a 8,2 m de largura.
- **Velocidade:** o dash muda o rumo e guarda a velocidade, sem criar nenhuma. Quem vem rápido sai rápido para o lado.
- **Recarga:** um dash a cada 3 segundos, com sinal discreto na tela. Grudar a teia não recarrega, senão dá para usar sem parar.
- **Preso na teia:** Espaço solta, como hoje, e Espaço de novo com a direção dá o dash. Testar se precisa virar um toque só.
- **Parede no caminho:** o bicho gruda e já sai correndo nela, como acontece hoje quando ele bate em velocidade.
- **Tiro:** não fica invencível. Escapa porque sai da mira.
- **Arma dourada:** o dash não acende o dourado, por ser fácil demais. Ele também não apaga.
- **Bots:** sem dash no começo.

### Animação

Cada bicho com a sua, e todas com rastro curto da cor dele e um som seco (ver "Sons"):

- **Gato:** parafuso de lado, com o cachecol enrolando.
- **Cachorro:** rolamento de agente, segurando os óculos.
- **Sapo:** encolhe e dispara, com as pernas esticadas.
- **Rato:** vira bolinha e gira.

### Onde mexe

- `src/sim/player.ts`: o dash entra junto do pulo duplo, em `stepPlayer`, com os números em `T`.
- `src/sim/bot.ts`: os bots usam o pulo duplo com direção, então precisam continuar com o pulo antigo.
- `src/net/protocol.ts`: evento novo, com a direção, para os outros verem a animação.
- `src/render/character.ts` e `src/audio.ts`: pose de cada bicho, rastro e som.

### Como saber que deu certo

- Testes: distância do dash, velocidade que não cresce nem repetindo, recarga, dash contra a parede sem atravessar, pulo duplo igual ao de hoje com W ou sem direção.
- Jogando: só a pessoa consegue dizer se ficou "clean", sem tranco.

### Decidido

- O dash serve para entrar **nos vãos entre os prédios**, e não dentro deles (a pessoa escolheu em 2026-12-19). Os prédios continuam maciços.
- Por isso, o dash precisa caber no vão mais estreito, de 5,5 m: quem mira no vão entra nele, sem bater na quina e parar. Incluir isso nos testes, com a câmera junto.

## De onde veio o tiro (escolhida)

A pessoa validou em 2026-12-19: "mostrar de onde vem o tiro, sinalizando certinho, tipo, pelo hitmark".

**Problema:** hoje a tela só fica vermelha por igual, o som do tiro não tem lado, e tiro de mais de 90 m não faz barulho.

- **Marca:** um arco vermelho em volta da mira aponta para quem acertou. Tiro de trás aparece embaixo da mira.
- **Altura:** o arco em cima da mira quer dizer na frente, então tiro bem de cima ou bem de baixo ganha também uma setinha para cima ou para baixo.
- **Acompanha:** se a pessoa vira a câmera, o arco gira junto e continua apontando certo.
- **Tempo:** some em pouco mais de 1 segundo. Outro tiro da mesma pessoa renova, sem empilhar.
- **Vários ao mesmo tempo:** um arco para cada atirador, no máximo três.
- **Força:** tiro mais forte, arco mais grosso. Tiro dourado, arco dourado.
- **Som:** o tiro vem do lado certo, e o de quem acertou você se ouve mesmo de longe.
- **Tela vermelha:** fica mais fraca, para não esconder o arco.
- **Não entrega demais:** mostra só a direção, sem nome nem distância, e não aparece para tiro que errou.

**Onde mexe:** `index.html`, `src/style.css`, `src/main.ts` e `src/audio.ts`. O aviso de dano (`dano`) já traz quem atirou, então o servidor não muda, menos para saber se o tiro era dourado.

**Como saber que deu certo:** conferir no navegador com tiros da frente, dos lados, de trás, e virando a câmera no meio. Pode ser feita antes do dash, porque ajuda a escolher o lado da fuga.

## Olhar para trás (escolhida)

Validada em 2026-12-19: "achei ótimo". Segurar o clique da roda do mouse vira a câmera para trás, sem mudar o rumo do bicho. Soltou, volta.

- **Giro:** rápido, uns 0,1 s para ir e para voltar, sem tranco.
- **Roda travada:** enquanto estiver apertada, não troca de arma.
- **Comandos:** A, D e dash continuam valendo pelo rumo do bicho, como se a câmera não tivesse virado. Testar se confunde: na tela, a direita dele aparece à esquerda.
- **Tiro:** não atira olhando para trás, só olha (a pessoa escolheu em 2026-12-19).
- **Onde mexe:** `src/main.ts`, comandos e câmera. O clique da roda precisa de `preventDefault`, senão o navegador liga a rolagem automática.

## Acerto que sobe de tom (escolhida)

Validada em 2026-12-19: "incrível". Serve para saber de ouvido que está acertando o rastreio: cada acerto seguido toca o próximo som da subida.

- **Subida:** notas de uma escala, uma depois da outra, sempre para cima. O topo chega junto com a derrubada de um alvo de vida cheia.
- **Pelo dano, e não pela bala:** fuzil, SMG e arma dourada precisam de números diferentes de acertos. Cada acerto sobe o tanto do dano que deu, e assim o topo é o mesmo em todas.
- **Perdeu o rastreio:** uma bala fora não zera. Uns 0,4 s sem acertar, sim, e volta para a primeira nota. Trocar de alvo também zera.
- **Marca de acerto:** cresce um pouco junto com a nota.
- **Derrubou:** fecha com um som próprio, que resolve a subida.
- **Shotgun:** são poucos tiros, então cada um sobe vários degraus de uma vez.
- **Bots:** têm menos vida e caem antes do topo.
- **Onde mexe:** `hit`, em `src/audio.ts`, que hoje toca sempre a mesma nota, e `onShot`, em `src/main.ts`. O som vem do ElevenLabs (ver "Sons"). Só a pessoa consegue julgar se agrada ou cansa.

## Bala raspando (escolhida)

Validada em 2026-12-19: "interessantíssimo". A pessoa quer a direção bem definida: de cima, da direita, da esquerda.

- **Som:** zunido curto do lado em que a bala passou.
- **Na tela:** um risco branco fino na borda, do mesmo lado. O ouvido separa bem esquerda e direita, mas não cima e baixo, então a tela completa.
- **Não confunde com o acerto:** branco e na borda é bala que errou. Vermelho e em volta da mira é bala que acertou.
- **Quando toca:** bala a menos de uns 3 m do corpo, sem prédio no meio, com intervalo mínimo por atirador, para não virar barulheira.
- **Onde mexe:** `othersFire`, em `src/main.ts`, que já desenha o tiro dos outros, mais `src/audio.ts` e `src/style.css`. O servidor não muda.

## Vida em número e rastro de quem está fraco (escolhida)

- **Número:** a barra de vida da pessoa mostra quanto ela tem, de 0 a 100. Por dentro a vida é 12, então a tela converte e arredonda para cima, para nunca mostrar 0 em quem está vivo.
- **Cura certa:** derrubar alguém dá 8 de 12 hoje (`KILL_HP`), que na tela seria +67, e o aviso diz +60. Com o número aparecendo, `KILL_HP` precisa ser 7,2.
- **Rastro:** quem está com 30 de vida ou menos pinga sangue vermelho de desenho animado, em gotas redondas que somem em uns 4 segundos. Igual para os quatro bichos, o que resolve o sapo, que não tem pelo.
- **Para todos:** vale para gente e para bot, contando a vida em proporção.
- **Para quando cura:** passou de 30, para de pingar.
- **Muda uma decisão antiga:** o `CLAUDE.md` diz que a derrubada é "sem sangue". O estouro continua sem sangue, com pelos, roupa e objeto. Só o rastro de quem está fraco tem.
- **Onde mexe:** `index.html`, `src/style.css`, `src/main.ts`, `src/remote.ts`, `src/render/fx.ts` e `src/net/protocol.ts`. A vida dos outros já viaja na pose.

## Nascer voando (escolhida)

Validada em 2026-12-19. Hoje o bicho volta parado em cima de um telhado, num jogo em que ficar parado é desvantagem.

- **Como volta:** cai do céu já em velocidade, na direção da briga, e pode grudar a teia na hora. Vale para a primeira entrada também.
- **Seguro:** o servidor escolhe um ponto com caminho livre, sem prédio logo à frente. Quem não apertar nada só pousa.
- **Proteção:** continuam os 2 segundos de hoje, que acabam no primeiro tiro. Se a queda durar mais que isso, rever.
- **Arma:** nasce normal, nunca dourada.
- **Bots:** continuam nascendo nos telhados.
- **Onde mexe:** `roof`, `place` e `revive`, em `server/room.ts`, as mensagens `oi` e `volta`, que hoje só levam a posição, e `appear`, em `src/main.ts`.

## Mira que avisa (escolhida)

Validada em 2026-12-19. Com a shotgun na mão, a mira muda quando o alvo está na distância em que um tiro derruba alguém de vida cheia.

- **Distância:** 17 m com a arma normal e 28 m com a dourada. Para bot, que tem menos vida, vai mais longe.
- **Sinal:** o círculo da shotgun fica cheio e mais grosso, para não depender só de cor.
- **Só com caminho livre:** não avisa através de prédio.
- **Promete o que cumpre:** a conta sai de `damageAt`, a mesma do dano, para nunca avisar e não derrubar quando o tiro pega em cheio.
- **Onde mexe:** `#cone`, em `index.html`, `src/style.css` e `src/main.ts`.

## Passou voando (escolhida, muito importante para a pessoa)

Validada em 2026-12-19: "é muito importante, porque se uma pessoa passa perto assim, tem que ter esse whoosh".

- **Quando toca:** alguém cruza a menos de uns 12 m, com diferença de velocidade de pelo menos 15 m/s. Vale para gente e para bot.
- **Movimento:** o som atravessa de um ouvido para o outro, acompanhando o lado em que a pessoa passou, e o mais forte é no ponto mais perto.
- **Força:** mais perto e mais rápido, mais alto. Precisa aparecer mesmo no meio do tiro.
- **Uma vez por passagem:** nunca vira som constante, porque vento contínuo já incomodou.
- **Variação:** a pessoa ouviu nove e escolheu uma só, a A3. A altura varia um pouco a cada vez.
- **Onde mexe:** `src/main.ts`, `src/remote.ts` e `src/audio.ts`. O servidor não muda.

## Coração na vida baixa (escolhida)

Validada em 2026-12-19. Com 30 de vida ou menos, a pessoa ouve um batimento baixo, e o resto do som fica um pouco abafado.

- **Começa e para** no mesmo ponto do rastro de sangue. Curou, volta ao normal.
- **Acelera** um pouco quanto menos vida tiver.
- **Não abafa o que avisa:** bala raspando, passou voando, acerto que sobe e o tiro de quem acertou continuam limpos.
- **Só para quem está fraco:** os outros não ouvem.
- **Cuidado:** som constante já incomodou a pessoa uma vez, então é baixo e com pausa entre as batidas.
- **Onde mexe:** `src/audio.ts`, com uma saída separada para os sons que avisam, e `src/main.ts`.

## Barulho da briga (escolhida)

Validada em 2026-12-19: "muito interessante". Tiroteio longe se ouve abafado e do lado certo, para achar a briga de ouvido. Hoje, tiro a mais de 90 m não tem som, e a cidade tem uns 620 m de lado.

- **Alcance:** de 90 a uns 300 m. Quanto mais longe, mais baixo e mais abafado.
- **Só a briga mais perto:** no máximo três atiradores por vez. Briga com gente passa na frente de briga só de bots, porque eles atiram uns nos outros o tempo todo e isso viraria zoada.
- **Gravação:** usa os sons de arma que já existem, sem gastar créditos.
- **Onde mexe:** `othersFire`, em `src/main.ts`, e `shot`, em `src/audio.ts`.

## Eco nos vãos (escolhida)

Validada em 2026-12-19: "interessantíssimo". Dentro do vão, tiro, vento e teia ganham eco. Saiu, o som abre de novo.

- **Quando entra:** parede perto dos dois lados, com até uns 9 m entre elas, e o bicho abaixo do topo dos prédios. A rua, com 22 m, não conta.
- **Passagem suave:** uns 0,2 s para entrar e sair, para não estalar em quem cruza rápido.
- **Quem veio atrás:** teia e tiro de outra pessoa dentro do mesmo vão também ecoam.
- **Continuam limpos:** os sons que avisam perigo ficam com pouco eco, para o lado deles não se perder.
- **Eco é efeito, não gravação:** feito no código, por cima dos sons do jogo.
- **Onde mexe:** `src/audio.ts`, com uma saída de eco, e `src/main.ts`, que mede as paredes com `raycast`. Conferir se não pesa.

## A cidade sente a bala (escolhida)

Validada em 2026-12-19. A pessoa quer a cidade mais viva: tiro na lateral, no prédio e no vidro, e o vidro quebra.

- **Janela:** estoura em cacos e fica quebrada por uns 20 segundos.
- **Parede:** pó e uma lasca da cor do material (tijolo, reboco ou madeira).
- **Metal:** faísca, em poste, carro e trem.
- **Vale para o tiro de todo mundo**, e cada tela calcula o seu. É enfeite: não abre passagem nem muda a física.
- **Limite:** uns 40 vidros quebrados por vez, os mais antigos se consertam primeiro, e efeito completo só de perto.
- **Cuidado:** cada janela existe duas vezes, modelada de perto e em foto de longe (`PERTO`, em `src/render/predios.ts`). O vidro quebrado precisa funcionar nas duas.
- **Onde mexe:** `src/render/predios.ts`, `src/render/fx.ts`, `onShot` e `othersFire` em `src/main.ts`, e `src/audio.ts`.

## Trem no alto (escolhida)

Validada em 2026-12-19: "insana". Não é no céu: é uma trilha entre os topos dos prédios, com um trem que roda sem parar. Dá para subir nele, usar de cobertura e grudar o fio.

- **Caminho:** um quadrado em volta do centro, pelo meio das ruas a 102 m da torre central. Medido em 2026-12-19: 816 m de volta, e um trilho de 7 m de largura não encosta em prédio nenhum. Não muda a planta da cidade.
- **Altura:** uns 60 m. Os prédios ao lado têm entre 50 e 93 m, com 67 no meio, então o trem passa entre os topos.
- **Sustentação:** vigas presas nas laterais dos prédios, sem pilar na rua.
- **Conflito:** duas correntes de ar ficam no caminho. Ver se o trilho ganha um vão ali ou se elas mudam de lugar.
- **Velocidade:** uns 25 m/s, uma volta em pouco mais de 30 s. Nas curvas, arredondar.
- **Vagões:** três ou quatro, com o meio aberto, para atravessar por dentro e ter cobertura dos dois lados.
- **Cobertura de verdade:** o trem para bala. O navegador e o servidor precisam concordar sobre isso.
- **Fio:** grudou no trem, o ponto preso anda junto e puxa o bicho.
- **Atropelar:** arremessa, não machuca. Antes de chegar, buzina e faz barulho no trilho.
- **Não vira acampamento:** parado em cima do trem conta como parado, então o dourado apaga.
- **Rede:** a posição sai do relógio da sala, igual ao Pombão (`GiantPath`), então não viaja nada.
- **Bots:** no começo só desviam. Depois podem usar.
- **Trabalho:** grande. Hoje nada em que se pisa ou gruda se mexe. Fazer numa fase só dele, com testes de não atravessar o chão do vagão nem criar velocidade sem fim.
- **Onde mexe:** `src/sim/city.ts`, `src/sim/player.ts`, `src/sim/hook.ts`, `src/sim/combat.ts`, `server/room.ts` e um desenho novo em `src/render`.

## Telão com replays (escolhida)

Validada em 2026-12-19: "insana". Um prédio principal com telão nas quatro laterais, passando replays sem parar.

- **Prédio:** a torre vermelha do centro, que continua com 80 m. Medido em 2026-12-19: com o telão a 70 m de altura, dá para ver de 56% dos pontos testados no ar, quase o mesmo do melhor prédio da cidade (59%). E o trem dá a volta em torno dele.
- **O que passa:** não existe rodada no jogo, então são as últimas derrubadas, uma atrás da outra, com o nome de quem derrubou. Sem derrubada nova, repete as melhores: mais longe, mais rápida, com arma dourada.
- **Como grava:** cada tela já recebe a posição de todo mundo 30 vezes por segundo. Basta guardar os últimos segundos antes de cada derrubada e encenar de novo com a câmera atrás de quem derrubou.
- **Custo:** é desenhar a cidade de novo dentro do telão. As quatro telas mostram a mesma imagem, pequena, uns 15 quadros por segundo, e só quando alguma aparece na câmera.
- **Não entrega posição:** só mostra derrubada que já passou há alguns segundos.
- **Em duas partes:** primeiro o telão com a cara dos bichos e os nomes, depois o replay de verdade.
- **Onde mexe:** `src/render/town.ts`, `src/main.ts`, `src/remote.ts` e um arquivo novo para o replay. O servidor não muda.

## Fio que canta (escolhida, com ajuste da pessoa)

Validada em 2026-12-19, com uma condição dela: só toca depois de **2 segundos** segurando o fio.

- **Som:** corda esticada, baixa, que sobe com a velocidade. Entra aos poucos e some ao soltar.
- **Fim do fio:** ele solta sozinho com 9 segundos (`MOVE.hold`). No último segundo e meio, o som fica mais tenso e avisa.
- **Onde mexe:** `src/audio.ts` e `src/main.ts`.

## Prédio em obra (escolhida: fica no mapa)

A pessoa achou que só funciona **se o espaço entre os andares for muito grande** (2026-12-19). Um andar comum não serve mesmo: a câmera fica de 5 a 7 m atrás do bicho, e balançar pede altura.

- **Medida:** a rua tem 22 m de largura e já é boa de balançar. Então cada andar teria uns **20 m de altura**, e o prédio inteiro só três andares.
- **Aberto:** sem parede nenhuma, colunas só nos cantos e poucas no meio, e um vão central de uns 14 m que atravessa os andares, para subir e cair por dentro.
- **Lugar:** o bloco em x -68, z -68. Medido em 2026-12-19: tem 39 x 37 m e 68 m de altura, e fica na quina do trilho do trem. Com o trilho a 60 m, dá para pular do trem para o último andar.
- **Planta:** trocar o bloco depois de a cidade estar pronta, sem sortear número novo, senão a cidade inteira muda.
- **Testada:** a pessoa decidiu em 2026-12-19 que ela fica.
- **Onde mexe:** `src/sim/city.ts` e `src/render/predios.ts`. O fio só gruda em face de lado, então as vigas precisam ter altura para ele pegar.

## Guindaste (escolhida)

Validada em 2026-12-19: "incrível, pode fazer". Um braço que gira sem parar. Quem gruda o fio na ponta é levado e lançado ao soltar.

- **Lugar:** em cima da obra. Um braço de uns 40 m gira por inteiro sem bater em nada, porque não há prédio a menos de 42 m do centro do bloco. Ele passa por cima do trilho.
- **Velocidade:** uma volta a cada 16 s, o que dá uns 16 m/s na ponta. O resto do lançamento vem do balanço da pessoa.
- **Limite:** o lançamento nunca passa da velocidade máxima de hoje (`T.top`).
- **Depende do trem:** usa a mesma base, de fio preso em coisa que se mexe, com a posição tirada do relógio da sala.

## Tempestade (escolhida)

Validada em 2026-12-19: "ótima". De vez em quando, uns 2 minutos de chuva na cidade inteira.

- **Quando:** em algumas noites, uma sim e outra não. A noite dura uns 2 minutos a cada 10, o mesmo tempo da tempestade, então ela ocupa a noite inteira. O servidor decide, e o céu fecha no fim da tarde, como aviso. A pessoa falou em tempestade de noite ao validar o raio.
- **Relâmpago:** a cada 8 a 15 s, um clarão que mostra a silhueta de todo mundo contra o céu.
- **Trovão:** chega um ou dois segundos depois e cobre o som dos tiros. Boa hora para atacar sem ser ouvido.
- **Não muda o movimento:** nada de escorregar na chuva. O movimento de hoje já está aprovado.
- **Chuva baixa:** o som dela é constante, e isso já incomodou a pessoa com o vento. Fica atrás de tudo, e os sons que avisam perigo continuam claros.
- **Clarão único:** nunca piscar várias vezes seguidas, por causa de quem tem sensibilidade à luz. Ter uma opção para deixar mais fraco.
- **Onde mexe:** `src/render/daylight.ts`, `src/render/town.ts`, `src/audio.ts`, `server/room.ts` e `src/net/protocol.ts`.

## Raio no telhado (escolhida)

Validada em 2026-12-19: "muito boa". Só de noite, com tempestade: quem fica parado num telhado leva um raio.

- **Conta:** 1,5 s parado no telhado e o pelo arrepia, com um chiado subindo. Mais 1 s parado e o raio cai. A pessoa pediu algo entre 1,5 e 2 s, então testar os dois tempos.
- **Escapou:** saiu do lugar durante o arrepio, não cai nada.
- **Parado é:** quase sem sair do lugar, e não só sem velocidade, para não dar para enganar andando em círculo pequeno.
- **Dano:** tira metade da vida cheia e arremessa, sem derrubar quem está com a vida cheia (confirmado pela pessoa em 2026-12-19).
- **Quem derrubou:** se o raio derrubar alguém, conta a queda, mas não dá kill a ninguém.
- **Todos veem:** o raio aparece de longe e entrega o telhado.
- **Sapo:** não tem pelo, então fica com os olhos arregalados e a pele faiscando.
- **Não vale** para quem acabou de nascer, nem dentro da obra ou do trem, que têm teto.
- **Onde mexe:** `server/room.ts` conta o tempo e decide o dano. O desenho fica em `src/render`, e o arrepio em `src/render/character.ts`.

## Apagar a luz (escolhida)

Validada em 2026-12-19: "insano". De noite, atirar no poste ou bater nele apaga a luz, e a janela também apaga.

- **Poste:** apaga com tiro ou com trombada forte. Pisca, estala e fica apagado por uns 40 segundos.
- **Janela:** o tiro que quebra o vidro também apaga a luz daquele quarto. Volta quando o vidro se conserta.
- **Letreiro de loja:** apaga com tiro, igual ao poste.
- **De dia:** o poste balança e o vidro quebra, mas não há luz para apagar.
- **Igual para todo mundo:** poste apagado muda quem enxerga quem, então o servidor guarda quais estão apagados e avisa. Janela é enfeite, e cada tela faz a sua.
- **Como a luz funciona hoje:** o clarão dos postes é pintado pela placa de vídeo, sem luz de verdade, e o da esquina sai de uma conta que vale para todas (`massa.ts`). Precisa de uma tabela dizendo quais estão apagados. A trombada no poste já é percebida em `rua.ts`.
- **Escuro tem que esconder:** hoje a luz do poste não muda o bicho, só o chão e as paredes. Para dar emboscada, o bicho também precisa escurecer ali, sem sumir de perto.
- **Nome e barra de vida:** em trecho apagado, os dos outros somem de longe e continuam de perto (confirmado pela pessoa em 2026-12-19). No resto da cidade, nada muda.
- **Onde mexe:** `src/render/massa.ts`, `src/render/rua.ts`, `src/render/predios.ts`, `src/remote.ts`, `src/net/protocol.ts` e `server/room.ts`.

## Deslizar no trilho (escolhida)

Validada em 2026-12-19: "ótima". Cair no trilho do trem com Shift faz o bicho deslizar por ele em alta velocidade, soltando faísca.

- **Comando:** o mesmo Shift de deslizar no chão, sem tecla nova. Espaço pula fora, guardando a velocidade.
- **Sentido:** o que a pessoa já vinha. Dá para ir contra o trem, por conta e risco.
- **Velocidade:** guarda a que a pessoa trouxe, com mínimo de uns 25 m/s, a do trem, e máximo de uns 45 m/s, abaixo do limite de hoje (`T.top`, 62).
- **Curva:** o bicho segue o trilho sozinho e inclina o corpo.
- **Cansaço:** o freio do deslize no chão (`tired`) não vale aqui.
- **Atira normalmente** enquanto desliza. Não acende o dourado sozinho, senão bastaria ficar dando volta.
- **Animação:** cada bicho com a sua pose, como no dash.
- **Depende do trem** e faz parte da fase dele.

## Apagão (escolhida, com ajuste da pessoa)

Validada em 2026-12-19: "muito top". De noite, um gerador no topo de um prédio alimenta a cidade. Atirou até estourar, a **cidade inteira** apaga por **15 segundos** (30 era muito, segundo ela), com o barulho da energia morrendo.

- **Como apaga:** bairro por bairro, em cerca de 1 segundo, a partir do gerador. Volta do mesmo jeito.
- **Apaga:** postes, janelas, letreiros e telão.
- **Continua aceso:** tiro, arma dourada, farol do trem e dos carros, e relâmpago.
- **Vida do gerador:** uns 15 tiros de fuzil, para dar tempo de alguém impedir.
- **Uma vez por noite.** De dia fica desligado e não leva dano.
- **Lugar:** troca de prédio a cada noite, entre três ou quatro, para ninguém acampar esperando. Faz um zumbido e tem uma luz, para dar para achar.
- **Igual para todos:** o servidor guarda a vida dele e avisa.
- **Nome e barra de vida:** igual a "Apagar a luz": somem de longe enquanto durar.
- **Depende de "Apagar a luz"**, que cria o jeito de desligar cada luz.

## Sons

**Todos os sons deste plano são criados no ElevenLabs, pelo MCP já conectado. A pessoa autorizou usar os créditos para isso em 2026-12-19 e reforçou: lembrar sempre disso.** Gerar os de cada fase quando ela começar, e não tudo de uma vez.

| Som | O que precisa |
| --- | --- |
| Acerto que sobe | uma nota curta e limpa. O código muda a altura dela, para a subida ficar afinada e igual |
| Fim da subida | o fechamento de quando derruba |
| Bala raspando | um zunido curto, o B1 |
| Passou voando | um *whoosh*, o A3. O código move de um ouvido para o outro |
| Dash | um para cada bicho: gato A, cachorro A, sapo B e rato A |
| Arma dourada | acender, apagar e um brilho por cima do tiro: A, C e A |
| Nascer voando | a descida, curta, a B |
| Coração | uma batida. O código repete e acelera |
| Cidade | vidro quebrando, bala no tijolo, no reboco, na madeira e no metal |
| Trem | rodando no trilho, de longe e de perto, e a buzina |
| Fio que canta | corda esticada, em volta contínua |
| Guindaste | motor e rangido, só de perto |
| Tempestade | chuva em volta contínua e três trovões |
| Raio | o chiado subindo e a pancada |
| Apagar a luz | lâmpada estourando e o zumbido morrendo |
| Deslizar no trilho | metal raspando, em volta contínua, e a entrada no trilho |
| Apagão | zumbido do gerador, estouro, energia morrendo e energia voltando |

- Levar mais de uma opção de cada para a pessoa escolher de ouvido, como foi com as armas.
- Não trocar os sons das armas, que ela já escolheu.
- São muitos sons ao mesmo tempo. Ordem de quem aparece mais quando tudo toca junto: tiro que acertou você, bala raspando, passou voando, acerto que sobe, e só depois o resto.
- Arquivos em `public/sons`, curtos e leves, e carregados como os tiros em `loadGun`.

## Ficou de fora

Não implementar por conta própria nem trazer de novo sem motivo novo.

**Não agradaram ou foram descartadas em 2026-12-19:**

- **Briga:** último voo (pilotar o próprio estouro), varal de fio esticado no ar, vácuo (acelerar atrás de alguém), fura-vão (vão acende o dourado), derrubada que recarrega o dash, roupa no varal, tiro na cabeça (o dano das armas já basta), esquiva perfeita, coice da shotgun, hidrante.
- **Avisos e efeitos:** "faltou pouco" (mostrar a vida de quem derrubou você), derrubada com peso, tranco no corpo de quem leva tiro, narrador, bicho que pressente quem vem por trás, som da teia com lado, brilho no som de quem está dourado, olhos que brilham no escuro.
- **Cidade:** montar no Pombão, revoada de pombos, passarela de vidro, bola de demolição, caixa d'água.
- **Trazer gente:** coroa no líder, chegada que ensina jogando, convite com cartão, recordes e roupas por conquista, celular e portais de jogos.

**Apresentadas e nunca escolhidas:** canhão de lã (quarta arma, que arremessa), quarteirão quente, rival marcado, noite de caça, pombos dedo-duro e raspão (roubar o dourado passando perto).
