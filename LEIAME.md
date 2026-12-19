# Bichos no Ar

Terceira pessoa numa cidade grande: balanço entre prédios, tiro no ar, bots e outras pessoas na mesma partida.

- Rodar: `npm run dev`
- Testar: `npm test`
- Conferir e gerar a versão final: `npm run build`
- Rodar a versão final: `npm start`

## Colocar no ar

Um único processo Node entrega a página e roda a partida, na mesma porta. O endereço do site é o próprio link do convite.

- Com Docker: a hospedagem só precisa usar o `Dockerfile`.
- Sem Docker: Node 22 ou mais novo, instalar e montar com `npm ci --include=dev && npm run build`, iniciar com `npm start`.
- A porta vem da variável `PORT` (3000 se não houver).
- Verificação de saúde: `/estado`.

Cuidados:

- Precisa aceitar WebSocket e manter o processo ligado. Hospedagem só de arquivos estáticos não serve.
- Use **uma instância só**. Com duas, as pessoas caem em partidas separadas.
- Use HTTPS. O jogo troca sozinho para a conexão segura.
- Escolha uma região perto dos jogadores.
- O rank fica na memória e zera quando o servidor reinicia.

Ajustes opcionais, por variável de ambiente:

| Variável | Padrão | O que faz |
| --- | --- | --- |
| `BOTS` | 7 | quantos bots, de 0 a 9 |
| `MAX_JOGADORES` | 12 | limite de pessoas |
| `RITMO_BOTS` | 110 | velocidade dos bots em km/h |
| `MIRA_BOTS` | 1 | mira dos bots: 0 não atiram, 0.5 fáceis, 2 difíceis |
| `MINUTOS_DIA` | 10 | duração do dia completo |

## Onde mexer

- `src/sim/player.ts`: toda a física. Os números da sensação (gravidade, velocidade, pulo, mergulho, balanço) ficam juntos em `T`.
- `src/sim/kinds.ts`: o que muda de um bicho para outro (alcance, pulo, parede, jeito de puxar).
- `src/sim/hook.ts`: como o jogo escolhe o prédio da teia.
- `src/sim/city.ts`: a planta da cidade e onde ficam as correntes de ar (`DRAFT`). A força delas fica em `T`, no `player.ts`.
- `src/render/estilos.ts`: os estilos de prédio, com as cores, janelas, cornijas e nomes das lojas.
- `src/render/predios.ts`: monta a cidade, escolhe o estilo de cada bairro (`escolhe`) e decide o que é desenhado com detalhe.
- `src/render/calcada.ts`: calçadas, pracinhas, parques, árvores, postes, bancos e carros.
- `src/render/massa.ts`: o modelador das peças e o material pintado (tijolo, reboco, madeira, vidro com quarto atrás).
- `src/render/town.ts`: chão, carros andando, anúncios, céu, luz e a cidade de fundo.
- `src/render/drafts.ts`: desenho das correntes de ar (ventilador, riscos e folhas).
- `src/render/character.ts`: poses e animações.
- `src/render/looks.ts`: cores, roupas, textos dos bichos e elenco dos bots.
- `src/render/body.ts`: lê os modelos dos bichos e prende cada um no esqueleto do jogo.
- `src/render/clips.ts`: movimentos capturados de correr, andar e ficar parado (arquivo gerado, não editar na mão).
- `src/render/paint.ts`: troca a cor da roupa e do pelo na textura, para cada bot ter a sua.
- `src/render/heads.ts`: armas próprias de cada bicho.
- `src/sim/combat.ts`: armas. Cadência, balas, abertura e dano por distância ficam em `GUNS`.
- `src/render/guns.ts`: encaixe dos modelos da SMG e da shotgun na mão.
- `server/room.ts`: a partida (vida, kills, bots, quem entra e sai).
- `server/gunner.ts`: mira e rajadas dos bots.
- `src/net/protocol.ts`: o que o jogo e o servidor dizem um ao outro.
- `src/remote.ts`: como os outros aparecem na sua tela.
- `src/main.ts`: câmera, mira, comandos e painel.

`src/sim` não depende do visual, para os bots e o servidor online usarem as mesmas regras.

## Próximos passos

Nada combinado no momento. As correntes de ar estão prontas: como funcionam e como ajustar está em `docs/correntes-de-ar.md`.

As decisões já tomadas e o jeito de testar estão em `CLAUDE.md`.
