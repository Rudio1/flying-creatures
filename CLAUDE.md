# Bichos no Ar: guia para quem for mexer

Jogo de navegador em terceira pessoa: bichos se balançam entre prédios, como o Homem-Aranha, e atiram uns nos outros. Online, com pessoas e bots na mesma sala.

Leia também `LEIAME.md` (como rodar, colocar no ar, e o que cada arquivo faz). Correntes de ar: `docs/correntes-de-ar.md`. Toldo, Pombão e rua que reage: `docs/toldo-pombao-e-rua.md`. Relógio, rodas-gigantes e prédios furados: `docs/marcos.md`. Recarga e dano por distância: `docs/recarga.md`. Plano do PVP, com as próximas fases: `docs/plano-pvp.md`.

## Onde paramos (2026-12-19)

- **Última coisa feita:** modelo do fuzil trocado de AK-47 para M4A1, por código. Enviado ao GitHub com o "pode enviar" dela. Falta ela dizer se agradou.
- **Também feito:** login opcional com Google e estatísticas guardadas em SQLite, etapa 1, em 2026-12-19. Enviado ao GitHub com o "pode enviar" dela. Falta a pessoa criar o cadastro no Google e o volume no Easypanel: `docs/login-e-estatisticas.md`. O login de verdade ainda não foi testado. Próximas etapas: rank geral (só kills em gente) e extras.
- **Também enviado:** shotgun semiautomática, pedida por ela em 2026-12-19. Enviada ao GitHub com o "pode enviar" dela. Falta ela jogar e dizer se ficou como queria. Números em `docs/recarga.md`.
- **Também feito:** recarga nas três armas e dano que cai com a distância, principalmente na SMG, pedidos por ela em 2026-12-19. Enviado ao GitHub com o "pode enviar" dela. Os sons são a opção A de cada um, provisórios: falta ela escolher em `docs/sons-recarga/ouvir.html`, jogar e dizer se os números agradam. Detalhes em `docs/recarga.md`.
- **Também enviado:** relógio vazado, duas rodas-gigantes maiores que os prédios e 29 prédios furados no alto, e o telão da torre saiu, tudo pedido por ela em 2026-12-19 e enviado ao GitHub com o "dar push" dela. Detalhes e o que ela precisa julgar em `docs/marcos.md`. Falta ela dizer o que achou desta versão.
- **Também enviado:** fase 4 do plano do PVP, "Coisas que se mexem" (trem, deslizar no trilho, guindaste, prédio em obra e replays no telão), no `300c4bc` de 2026-12-19. Ela escolheu os sons, achou ótimos o trem, o guindaste e a obra, e a obra fica.
- **Também enviado:** fase 3, "Cidade viva", no `85e11d3` de 2026-12-19, junto com tudo marcado abaixo. Os sons já foram escolhidos por ela. Falta dizer o que achou.
- **Pombão fora do jogo** a pedido da pessoa (2026-12-19), que vai terminar depois. O código continua, desligado por `giant: 0` em `DEFAULTS` (`server/room.ts`). Não religar sem ela pedir. Como voltar: `docs/toldo-pombao-e-rua.md`.
- **Também enviado:** fase 2, "Manobra vira vantagem" (dash, nascer voando e arma dourada). Ela escolheu os sons e mandou começar a fase 3.
- **Também enviado:** fase 1, "Sentir a briga". Ela escolheu os sons e disse "top" antes de mandar começar a fase 2.
- **Também enviado:** pombos e Pombão refeitos: modelo, asas, voo, colisão, mais vida e menos cura. Falta a pessoa jogar e dizer se agradou.
- **Também enviado:** balanceamento, já aprovado por ela. Todos os bichos se movem como o rato, shotgun mais forte e de mais alcance, e fuzil com modelo de AK-47 (hoje é uma M4A1).
- **Também enviado:** toldo que joga para cima, Pombão e rua que reage, mais o botão dev que para os bots. Falta ela dizer se a força e os sons agradam.
- **Também enviado:** o bicho derrubado incha e estoura em pelos (`src/render/estouro.ts`), pedido pela pessoa. Ela gostou da ideia pronta ("top"), mas falta dizer se o efeito e o som (`puff`, em `src/audio.ts`) agradam.
- **Antes disso:** visual novo da cidade inteira, cura de 60% ao derrubar alguém e pombo mais fraco. Enviado ao GitHub (`Rudio1/flying-creatures`, branch `main`) em 2026-12-19, junto com a torre do centro mais baixa.
- **Atenção:** a cópia em `Documents\Bichos no Ar\bichos-no-ar` não tem `.git`. O clone do repositório fica ao lado, em `Documents\Bichos no Ar\flying-creatures`: as mudanças são copiadas para ele e o commit é feito lá. Cada envio continua precisando de um "pode enviar".
- **Falta a pessoa dizer:** se a força do vento e o som da entrada agradam. Ela ainda não deu retorno. Onde ajustar cada coisa está em `docs/correntes-de-ar.md`.
- **Falta a pessoa fazer:** o deploy na VPS. Até a última conversa, não havia notícia de que foi feito.
- **Próxima tarefa:** trocar os sons da recarga pelos que ela escolher e ajustar os números. Depois, ouvir a pessoa sobre o relógio, a roda e os furos, e ajustar. O plano do PVP acabou: não há fase 5. Perguntar antes de começar qualquer mecânica.
- **Servidor de desenvolvimento:** um que já estivesse ligado antes do relógio e da roda precisa ser reiniciado. O servidor antigo não conhece essas peças.
- **Cópias de segurança:** `Documents\Bichos no Ar\copia-antes-da-fase-1`, `copia-antes-da-fase-2`, `copia-antes-da-fase-3` `copia-antes-da-fase-4`, `copia-antes-do-relogio`, `copia-antes-da-recarga` e `copia-antes-do-login`, com o projeto como estava antes de cada uma.
- **Para começar em outra máquina:** clonar o repositório, Node 22 ou mais novo, `npm ci` e `npm run dev -- --port 5174 --strictPort`. Os modelos e sons já vêm em `public/`.

## Como trabalhar com a pessoa dona do projeto

- Responder em português do Brasil, simples e direto.
- Não fazer `git push` sem autorização: cada envio precisa de um "pode enviar". O deploy na VPS (Easypanel, pelo `Dockerfile`) é feito pela própria pessoa, e um deploy derruba a partida em andamento.
- Perguntar antes de gastar créditos. Os do Tripo acabaram em 2026-12-19. **Exceção:** os sons de `docs/plano-pvp.md` saem todos do ElevenLabs, pelo MCP conectado, e os créditos já estão liberados para eles. Levar opções para ela escolher de ouvido. Música não foi pedida.
- Comentários e textos do código em português, como já está.

## Decisões já tomadas

- Movimento "clean", nada duro, com Deadlock como referência. Animação bem feita é exigência.
- Todos os bichos se movem igual, com os números que eram do rato (`MOVE`, em `src/sim/kinds.ts`), pedido em 2026-12-19: ele andava bem melhor que os outros. Balanço com curva e volta completa, nunca puxão reto. Teia, gancho, língua e rabo são só aparência. O alvo também tem o mesmo tamanho para todos.
- A teia gruda no prédio que a pessoa olha e continua presa enquanto o botão estiver apertado.
- Sem queda de bala. O dano cai com a distância (2026-12-19, a pedido dela, porque a SMG "spama muito"): bastante na SMG, a partir de 25 m, e pouco no fuzil, só depois de 100 m. A shotgun é semiautomática, no estilo da XM1014 do CS, pedido por ela em 2026-12-19: um tiro a cada 0,4 s, derruba com dois até uns 18 m, e com um só se estiver dourada, até uns 14 m. Substitui a tabela do plano do PVP.
- O fuzil é uma M4A1 para todos os bichos, com fita da cor de cada um no pente (`src/render/fuzil.ts`). Trocada no lugar da AK-47 a pedido dela em 2026-12-19, **somente o modelo**: som, dano e recarga continuam os mesmos.
- Arma dourada: só manobra acende (volta completa, pulo de parede, toldo e rasante rápido). Corrente de ar e dash não. O tiro normal perdeu 20% junto, inclusive o dos bots, que não ganham dourada. Quem está dourado não perde velocidade ao levar tiro. Números em `OURO` (`src/sim/ouro.ts`) e `GUNS`.
- Dash: no ar, Espaço com A, D ou S, a cada 3 segundos. Só Espaço, ou com W, é o pulo duplo. Muda o rumo e nunca cria velocidade. Bots não usam.
- Gente nasce voando, caindo do céu na direção da briga. Bot nasce no telhado.
- Vida só volta derrubando alguém, gente ou bot (60%), um pombo (20%) ou o Pombão (80%, para quem dá o último tiro, quando ele voltar). Não existe regeneração. Bot não se cura. O pombo cai com 4 tiros de fuzil: com 5, a pessoa achou demais, e com 2, de menos (2026-12-19).
- Deslizar no chão freia aos poucos. Nada pode criar velocidade infinita: há teste para isso.
- R recarrega, liberado por ela em 2026-12-19. Não existe Q/E.
- Recarga: munição infinita, pente de 30 no fuzil, 35 na SMG e 7 na shotgun, que enche um cartucho por vez. Começa sozinha no pente vazio. Trocar de arma larga a recarga no meio.
- Poucos obstáculos nos telhados: as placas em `city.roofs` são só enfeite.
- A torre vermelha do centro tem 80 de altura (`CENTER`, em `src/sim/city.ts`), abaixo das vizinhas. Com 172, o pessoal acampava lá em cima. Não voltar a subir.
- Uma sala só, com pessoas e bots juntos. O endereço do site é o convite. Rank de kills só com gente, sem fim de partida.
- Cada bicho tem corpo, som e animação próprios, inclusive a pose no alto da volta completa (`LOOP`, em `character.ts`). O que eles conseguem fazer é igual.
- Derrubada é estouro de desenho animado, sem sangue: fumaça, pelos da cor do bicho, retalhos da roupa e um objeto dele (novelo, óculos, chapéu, queijo). O sapo não tem pelo e solta gotas. O pombo solta penas. Quem está com 30 de vida ou menos deixa rastro de sangue de desenho animado, mas o estouro continua sem sangue.
- Visual da cidade aprovado em 2026-12-19, e a pessoa adorou jogando: prédios modelados, no capricho dos bichos, em vez de caixas lisas. Feito por código, sem Tripo.
- Toldo dá impulso forte, Pombão tem bastante vida e a rua reage forte: foram pedidos assim (2026-12-19). A rua é só enfeite e não empurra ninguém.
- Nome e barra de vida visíveis, mas pequenos. Exceção prevista no plano do PVP: em rua apagada, os dos outros somem de longe.
- O jogo é PVP intenso, de alguns minutos, e quem se mexe leva vantagem sobre quem fica parado (2026-12-19). Escolhidos para isso: arma dourada por manobra, com tiro normal mais fraco, dash, trem no alto, guindaste, tempestade com raio, apagão e mais, tudo em `docs/plano-pvp.md`.
- Trem, trilho, guindaste e obra foram pedidos com modelos "insanos e bem feitos", encaixados no mapa (2026-12-19). O trem arremessa e não machuca, deslizar no trilho não acende a arma dourada, e bots só desviam. O prédio em obra começou como teste e **fica no mapa**, decidido por ela no mesmo dia.
- Relógio, roda-gigante e prédios furados (2026-12-19): servem para atravessar, grudar e se esconder no ar, sem mudar a movimentação. As rodas passam dos prédios, para serem achadas de longe e ninguém precisar descer. Os furos ficam no alto, porque embaixo são difíceis de achar. Vapor das chaminés, dirigível e prédio de gavetas foram apresentados e não escolhidos.
- **Sem telão:** o da torre do centro, com a cara de quem derrubou e os replays, foi retirado a pedido dela (2026-12-19). Ele existe no histórico, no `300c4bc`. Não trazer de volta sem ela pedir. A lista de derrubadas no canto da tela continua.
- Login é opcional e só com conta Google, escolhido por ela em 2026-12-19. Kills em gente e em bots são contadas separadas. Do Google só se guarda o número da conta.
- O som de vento já foi reclamado uma vez por soar estranho. Cuidado com ruído constante.
- Sons das armas escolhidos de ouvido pela pessoa (2026-12-19): fuzil C, SMG B, shotgun C. Não trocar sem pedir.
- Sons da fase 1 escolhidos de ouvido pela pessoa (2026-12-19), em `docs/sons-fase-1/ouvir.html`: passou voando A3, acerto C, fim da subida C, raspando B1, coração C, fio B. Ela quis uma gravação só para o whoosh e uma só para o zunido, sem sorteio. Não trocar sem pedir.
- Sons da fase 2 escolhidos de ouvido pela pessoa (2026-12-19), em `docs/sons-fase-2/ouvir.html`: dash do gato A, do cachorro A, do sapo B e do rato A, arma dourada acendeu A, apagou C, brilho do tiro A e descida B. Não trocar sem pedir.
- Sons da fase 3 escolhidos de ouvido pela pessoa (2026-12-19), em `docs/sons-fase-3/ouvir.html`: vidro C, tijolo A, reboco B, madeira A, metal B, poste apagando A, chuva A, trovões 1 B, 2 A e 3 B, arrepio B, raio C, zumbido do gerador A, gerador estourando B, energia morrendo B e energia voltando B. Não trocar sem pedir.
- Sons da fase 4 escolhidos de ouvido pela pessoa (2026-12-19), em `docs/sons-fase-4/ouvir.html`: trem de perto B, trem de longe B, buzina B, motor do guindaste A, rangido A, deslizando no trilho B e entrou no trilho B. Não trocar sem pedir.

**Fora por enquanto, por decisão de 2026-12-19:** partida com vencedor e poder por bicho. Outras ideias foram apresentadas e não escolhidas (soltar na hora certa, chute na parede, teia no inimigo, voadora, cortar a teia, embalo). Não implementar por conta própria. As ideias descartadas na conversa do PVP estão em "Ficou de fora", no fim de `docs/plano-pvp.md`.

## Como o código funciona

- `src/sim` é a simulação, sem nada de visual, com passo fixo de 1/120 s. O navegador e o servidor rodam o mesmo código.
- Cada pessoa simula o próprio movimento e manda a posição 30 vezes por segundo. O servidor (`server/room.ts`) simula os bots e decide dano, vida e kills.
- Os bots não têm física própria: `src/sim/bot.ts` imagina futuros curtos com `stepPlayer` e aperta os mesmos botões que uma pessoa.
- `makeCity()` gera a cidade por semente. Navegador e servidor geram a mesma cidade, então ela não viaja pela rede. **Sortear mais um número no meio do `makeCity` muda a planta inteira.**
- Os modelos dos bichos (`public/modelos/*-corpo.glb`) são do Tripo. `src/render/body.ts` prende cada um no esqueleto do jogo. O rato veio sem esqueleto: as juntas e os pesos dele são calculados em `rigRat`.
- Correr, andar e ficar parado usam movimento capturado (`src/render/clips.ts`, gerado). O resto são poses em `src/render/character.ts`.
- Cidade: `src/render/predios.ts` monta tudo a partir das caixas de `makeCity`, sem mudar a física. Cada janela existe duas vezes: modelada, desenhada a menos de 54 m da câmera (`PERTO`), e como foto tirada ao abrir o jogo, desenhada no resto. A placa de vídeo troca uma pela outra janela por janela.
- Nada na fachada pode sair mais de uns 35 cm da parede, porque a física é uma caixa reta. Só a cornija e os anúncios passam um pouco disso, e toldo de loja fica só no térreo. Enfeite de rua não tem colisão.
- Correntes de ar: `city.drafts` é sorteado depois da cidade pronta, com sorteio próprio. `ride` em `player.ts` puxa só a velocidade vertical até um alvo. `lifted` diz se o vento está levando o bicho agora. Os outros sabem da entrada pelo evento `corrente` (código 8).
- Pombos: `src/sim/pombos.ts` é o voo (cada tela tem os seus) e `src/render/pombo.ts` o corpo e as asas, também do Pombão. O `pombo.glb` olha para +x e veio com asinhas coladas e rabo torto: `corpo` vira para +z e tira essas peças. Asas e rabo são feitos por código, com ossos. O corpo nunca entra em prédio, e há teste para isso.
- Estouro: `vanish` em `remote.ts` tira o bicho do jogo na hora, mas o corpo ainda incha por `INCHA` segundos antes de sumir. As peças crescem com a distância (`longe`), senão a derrubada vira farelo a 40 m, que é onde se briga. É só enfeite, cada tela sorteia o seu.
- Cidade viva: `src/sim/noite.ts`, `luzes.ts` e `gerador.ts` têm as regras, e `server/noite.ts` guarda postes e letreiros apagados, gerador, apagão e raio. Vidro quebrado é de cada tela. No `main.ts`, fica tudo na parte "Cidade viva".
- Luz apagada, apagão e vidro quebrado chegam aos materiais pelos uniforms de `src/render/luzes.ts`, e valem para a janela de perto e para a foto de longe. O `aSemente` do poste é o número da luz dele.
- O gerador tem uma marca que atravessa os prédios (`guia`, em `src/render/gerador.ts`), pedida pela pessoa, que não conseguia achá-lo.
- O relâmpago é um clarão só, nunca uma sequência, por causa de quem tem sensibilidade à luz. Há teste para isso.
- Coisas que se mexem: `city.hora` é o relógio da sala, no FIM do passo, e quem chama `stepPlayer` acerta antes. O lugar do trem e do guindaste sai dele, e nada viaja na rede. `city.boxes` só tem prédio. `city.pecas` são as outras caixas retas, `city.curvas` o trilho curvo e `city.moveis` os vagões (0 a 3) e o guindaste (4), que giram: `src/sim/moveis.ts` faz a conta no lugar próprio de cada um.
- Marcos: `src/sim/marcos.ts`. Um `Giro` também gira em pé (`rc`, `rs`, `wr`), e uma `Peca` pode ter argolas (`aros`). Peça com `rola` é inclinada ou gira em pé: arrasta quem está em cima, sem virar `p.base`. `city.moveis` tem o trem e o guindaste primeiro (`city.soltos`), e os ponteiros e a roda depois. `city.grupos` descarta cada marco inteiro quando está longe. `town.moveis` põe tudo no lugar da hora.
- `p.vel` é sempre no mundo, e `p.base` diz em que coisa móvel o bicho está apoiado. Parado no trem conta como parado (`relativo`). O fio em coisa móvel tem `web.peca`.
- Quem está no trem aparece deslocado em `remote.ts` (`desvio`), porque os outros são vistos 100 ms atrasados e o trem não. O servidor perdoa o mesmo atraso (`ATRASO`, em `server/room.ts`).
- O rosto do trem, o viaduto, a obra e o guindaste são feitos com `Massa` e `formas.ts`. As caixas da física usam os mesmos números (`VAGAO`, `GUINDASTE`, `OBRA`).
- Recarga: `src/sim/recarga.ts` conta as balas e o tempo, e `server/pente.ts` confere, perdoando um pouco. Os outros sabem pelo evento `recarga` (código 13). A animação sai de `maoDaRecarga`, `deita` e `levaCarga`, em `character.ts`, e o lugar da mão em cada arma é `MAO`, em `src/render/guns.ts`. O pente da SMG é recortado do modelo por posição (`soltaPente`).
- Arma dourada: o jogo acende na hora e o servidor confere, com as mesmas regras (`Manobras`, em `src/sim/ouro.ts`). O servidor só vê 30 posições por segundo, então perdoa um pouco (`RIGOR`, em `server/room.ts`), e conta os tiros pelo contador que vai na pose. Dano, brilho para os outros e arco dourado só saem se ele viu a manobra.
- Dash: `startDash`, `dashMove` e `findGap`, em `player.ts`. Quem mira perto de um vão entre prédios é guiado para o meio dele. `dashOut` é a velocidade com que sai, e o impulso nunca vira embalo.
- Nascer voando: `server/nascer.ts` testa a queda de verdade antes de escolher o ponto.
- As armas têm saída de áudio própria em `src/audio.ts`, para o compressor geral não achatar o tiro.
- Os sons que avisam perigo têm uma terceira saída, `aviso`: não abafa com pouca vida, quase não ecoa e baixa o resto por um instante (`abre`). Som novo que avisa perigo vai nela, pelo `toca`.
- Sentir a briga: `src/briga.ts` tem só as regras e os números (quando toca, quando aparece, a que distância), e `tests/briga.test.ts` confere. O desenho e o som saem de `src/main.ts`, na parte "Sentir a briga".
- A câmera pode olhar para trás: `olho` é para onde ela olha e `aim` é o rumo e a mira do bicho. Lado de som e arco usam a câmera.

## Testar

- `npx tsc --noEmit`, `npm test` e `npm run build` precisam passar.
- Servidor de desenvolvimento: configuração `bichos` em `.claude/launch.json`, porta 5174. Mudança em `server/` ou em código da simulação usado pela sala só vale depois de reiniciar o servidor.
- Botão "Dev: parar os bots" no menu, ou tecla B jogando: bots imóveis nos telhados. Só existe no modo de desenvolvimento (`dev` em `Options`, ligado pelo `vite.config.ts`).
- Salvar arquivo recarrega a página de quem está jogando no servidor de desenvolvimento, e mudar `vite.config.ts` reinicia o servidor. Na porta 5175, a pessoa liberou fazer isso sempre, mesmo com ela jogando (2026-12-19). Nas outras, conferir `/estado` antes.
- Tecla N jogando, só em desenvolvimento: pula para a próxima noite. Uma tem chuva e a outra não.
- `http://localhost:5174/estado` diz quantas pessoas estão jogando. Conferir antes de reiniciar.
- O navegador guarda nome e opções em `localStorage`, na chave `bichos-no-ar`. Não apagar.
- Em desenvolvimento, `window.jogo` ajuda a testar sem jogar:
  - `jogo.avanca(segundos, aCadaQuadro)` roda o jogo na mão, e `jogo.solta()` devolve o tempo normal.
  - `jogo.foto(ctx, x, y, w, h, angulo, altura, distancia, quem)` desenha uma foto num canvas 2D. Bom para montar uma grade de poses e bichos.
  - `jogo.choose('sapo')` troca o bicho, `jogo.cat.hold('smg')` troca a arma na mão, `jogo.hora(0.75)` vai para a noite.
  - `jogo.scene`, `jogo.camera` e `jogo.town.predios.update(camera, noite)` servem para fotografar a cidade de qualquer ponto. Chamar o `update` com a câmera da foto antes de desenhar, senão o detalhe de perto não aparece.
  - `jogo.municao.pente.smg = 3` muda as balas, e `jogo.municao.recarga` é a recarga em andamento.
  - `jogo.olhaTras(true)` vira a câmera para trás. `jogo.link.on.message({ t: 'dano', by: 201, damage: 1 })` finge um tiro do bot 201.
  - Com o painel do navegador escondido, o jogo roda a uns 3 quadros por segundo. Para testar movimento, usar `jogo.avanca`.
  - `jogo.ouro.acende(jogo.player.pos)` acende a arma dourada só na tela: o servidor continua recusando.
  - `jogo.ceu({ t: 'arrepio', who: jogo.link.id, on: true })` finge uma notícia do céu ou das luzes. `jogo.hora` muda só a tela, e `jogo.link.hora()` muda a sala.
  - `jogo.avanca` passa do tempo pedido em um quadro: num laço de tempo real, o jogo corre mais que o relógio.
  - `jogo.input` são os comandos e `jogo.player` é o estado do movimento.
  - `jogo.link.enter('Teste', 'gato')` entra na sala, e `jogo.remotes` são os outros.
- Som e sensação do movimento só a pessoa consegue julgar. Dizer isso em vez de afirmar que ficou bom.
