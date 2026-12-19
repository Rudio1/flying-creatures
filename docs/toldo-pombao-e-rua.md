# Toldo, Pombão e rua que reage

Pedidos em 2026-12-19: "o toldo pode dar um impulsão", "coloque o pombo com bastante vida" e "a rua que reage pode fazer ela reagir forte".

## Toldo que joga para cima

- Faz parte da física: vale igual para pessoas, bots e servidor. As lonas ficam em `city.awnings`, tiradas da planta pronta, sem sorteio. A forma (`LONA`, em `src/sim/city.ts`) é a mesma que o desenho usa.
- Só funciona caindo. Quem vem de baixo atravessa, e quem anda na calçada não é jogado.
- A força fica em `T`, em `src/sim/player.ts`: `awningMin` (37) é o salto mínimo, `awningMax` (50) o máximo, e `awningBack` quanto da queda volta. Mergulhar antes sobe mais. O pulo no ar volta a ficar disponível.
- Os outros jogadores sabem pelo evento `toldo` (código 9).

## Pombão

**Fora do jogo desde 2026-12-19**, a pedido da pessoa, que vai terminar depois. O código continua aqui. Para voltar: `giant: 1` em `DEFAULTS` (`server/room.ts`), ou `POMBAO=1` no ambiente, e devolver a linha dele na ajuda do `index.html`.

- Quem manda é o servidor: hora de chegar, vida e quem derrubou. Os números ficam em `GIANT`, em `src/sim/pombao.ts`.
- Vida: 340, mais 170 por pessoa além da primeira. Acertando tudo, uma pessoa sozinha leva uns 34 segundos. Ele fica 85 segundos e depois foge.
- Vem aos 75 segundos e, depois, 2 minutos e meio a 3 e meio após ir embora. A variável `POMBAO` muda a frequência (0 desliga).
- Quem dá o último tiro recupera 80% da vida (`GIANT_HEAL`, em `src/net/protocol.ts`). Não conta como kill. Os bots ajudam um pouco, mas nunca dão o tiro final.
- O caminho não viaja pela rede: navegador e servidor calculam o mesmo, sempre acima dos telhados e com espaço para as asas abertas.
- Corpo e asas são os mesmos do pombo comum (`src/render/pombo.ts`), só que maiores e batendo mais devagar.

## Rua que reage

- É só enfeite. Cada tela calcula a sua, e nada segura nem empurra ninguém. Os outros jogadores e os bots também mexem nas coisas.
- `src/render/rua.ts`: mesas e bancos voam para quem passa correndo, deslizando (mais forte), pousa pesado ou estoura por perto. Voltam ao lugar depois de uns 10 segundos, quando não há ninguém perto. Árvores e postes balançam.
- `src/render/carros.ts`: o carro freia e buzina para quem está na frente, capota com uma trombada, desvira e volta para a pista.
- Os sons são gerados por código em `src/audio.ts` (`boing`, `coo`, `boom`, `horn`, `crash`, `clunk`, `rustle`) e são provisórios até a pessoa ouvir.

## Parar os bots para testar

No modo de desenvolvimento, o menu tem um botão que deixa os bots parados em cima dos prédios, sem atirar. A tecla B faz o mesmo durante o jogo. Vale para a sala inteira. O servidor publicado ignora o pedido.
