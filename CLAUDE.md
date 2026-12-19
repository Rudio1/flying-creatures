# Bichos no Ar: guia para quem for mexer

Jogo de navegador em terceira pessoa: bichos se balançam entre prédios, como o Homem-Aranha, e atiram uns nos outros. Online, com pessoas e bots na mesma sala.

Leia também `LEIAME.md` (como rodar, colocar no ar, e o que cada arquivo faz). Correntes de ar: `docs/correntes-de-ar.md`.

## Onde paramos (2026-12-19)

- **Última coisa feita:** correntes de ar, no commit `1e8cc19`, já no GitHub (`Rudio1/flying-creatures`, branch `main`). Os 47 testes, o `tsc` e o build passam.
- **Falta a pessoa dizer:** se a força do vento e o som da entrada agradam. Ela ainda não deu retorno. Onde ajustar cada coisa está em `docs/correntes-de-ar.md`.
- **Falta a pessoa fazer:** o deploy na VPS. Até a última conversa, não havia notícia de que foi feito.
- **Próxima tarefa:** nenhuma combinada. Perguntar antes de começar qualquer mecânica e ver a lista do que ficou fora, abaixo.
- **Servidor de desenvolvimento:** um que já estivesse ligado antes das correntes precisa ser reiniciado, senão os bots dele não sentem o vento.
- **Para começar em outra máquina:** clonar o repositório, Node 22 ou mais novo, `npm ci` e `npm run dev -- --port 5174 --strictPort`. Os modelos e sons já vêm em `public/`.

## Como trabalhar com a pessoa dona do projeto

- Responder em português do Brasil, simples e direto.
- Não fazer `git push` sem autorização: cada envio precisa de um "pode enviar". O deploy na VPS (Easypanel, pelo `Dockerfile`) é feito pela própria pessoa, e um deploy derruba a partida em andamento.
- Perguntar antes de gastar créditos. Os do Tripo acabaram em 2026-12-19. ElevenLabs só quando for pedido. Música não foi pedida.
- Comentários e textos do código em português, como já está.

## Decisões já tomadas

- Movimento "clean", nada duro, com Deadlock como referência. Animação bem feita é exigência.
- A teia do gato é balanço com curva, nunca puxão reto. Cachorro usa gancho que puxa reto, sapo usa a língua como mola, rato usa o próprio rabo e dá a volta completa.
- A teia gruda no prédio que a pessoa olha e continua presa enquanto o botão estiver apertado.
- Sem queda de bala. Só a shotgun perde dano com a distância. Fuzil e SMG dão o mesmo dano em qualquer distância.
- Vida só volta derrubando pombo (30%). Não existe regeneração.
- Deslizar no chão freia aos poucos. Nada pode criar velocidade infinita: há teste para isso.
- Não existe tecla R nem Q/E.
- Poucos obstáculos nos telhados: as placas em `city.roofs` são só enfeite.
- Uma sala só, com pessoas e bots juntos. O endereço do site é o convite. Rank de kills só com gente, sem fim de partida.
- Cada bicho tem movimento, corpo e animação próprios, não só visual diferente.
- Nome e barra de vida visíveis, mas pequenos.
- O som de vento já foi reclamado uma vez por soar estranho. Cuidado com ruído constante.
- Sons das armas escolhidos de ouvido pela pessoa (2026-12-19): fuzil C, SMG B, shotgun C. Não trocar sem pedir.

**Fora por enquanto, por decisão de 2026-12-19:** partida com vencedor e poder por bicho. Outras ideias foram apresentadas e não escolhidas (soltar na hora certa, chute na parede, teia no inimigo, voadora, cortar a teia, embalo). Não implementar por conta própria.

## Como o código funciona

- `src/sim` é a simulação, sem nada de visual, com passo fixo de 1/120 s. O navegador e o servidor rodam o mesmo código.
- Cada pessoa simula o próprio movimento e manda a posição 30 vezes por segundo. O servidor (`server/room.ts`) simula os bots e decide dano, vida e kills.
- Os bots não têm física própria: `src/sim/bot.ts` imagina futuros curtos com `stepPlayer` e aperta os mesmos botões que uma pessoa.
- `makeCity()` gera a cidade por semente. Navegador e servidor geram a mesma cidade, então ela não viaja pela rede. **Sortear mais um número no meio do `makeCity` muda a planta inteira.**
- Os modelos dos bichos (`public/modelos/*-corpo.glb`) são do Tripo. `src/render/body.ts` prende cada um no esqueleto do jogo. O rato veio sem esqueleto: as juntas e os pesos dele são calculados em `rigRat`.
- Correr, andar e ficar parado usam movimento capturado (`src/render/clips.ts`, gerado). O resto são poses em `src/render/character.ts`.
- Correntes de ar: `city.drafts` é sorteado depois da cidade pronta, com sorteio próprio. `ride` em `player.ts` puxa só a velocidade vertical até um alvo. `lifted` diz se o vento está levando o bicho agora. Os outros sabem da entrada pelo evento `corrente` (código 8).
- As armas têm saída de áudio própria em `src/audio.ts`, para o compressor geral não achatar o tiro.

## Testar

- `npx tsc --noEmit`, `npm test` e `npm run build` precisam passar.
- Servidor de desenvolvimento: configuração `bichos` em `.claude/launch.json`, porta 5174. Mudança em `server/` ou em código da simulação usado pela sala só vale depois de reiniciar o servidor.
- `http://localhost:5174/estado` diz quantas pessoas estão jogando. Conferir antes de reiniciar.
- O navegador guarda nome e opções em `localStorage`, na chave `bichos-no-ar`. Não apagar.
- Em desenvolvimento, `window.jogo` ajuda a testar sem jogar:
  - `jogo.avanca(segundos, aCadaQuadro)` roda o jogo na mão, e `jogo.solta()` devolve o tempo normal.
  - `jogo.foto(ctx, x, y, w, h, angulo, altura, distancia, quem)` desenha uma foto num canvas 2D. Bom para montar uma grade de poses e bichos.
  - `jogo.choose('sapo')` troca o bicho, `jogo.cat.hold('smg')` troca a arma na mão, `jogo.hora(0.75)` vai para a noite.
  - `jogo.input` são os comandos e `jogo.player` é o estado do movimento.
  - `jogo.link.enter('Teste', 'gato')` entra na sala, e `jogo.remotes` são os outros.
- Som e sensação do movimento só a pessoa consegue julgar. Dizer isso em vez de afirmar que ficou bom.
