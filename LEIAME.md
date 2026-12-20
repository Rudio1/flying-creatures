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
- O rank da sala fica na memória e zera quando o servidor reinicia.
- O login com Google é opcional e guarda as estatísticas em `/app/dados`, que precisa ser um volume. Passo a passo: `docs/login-e-estatisticas.md`.

Ajustes opcionais, por variável de ambiente:

| Variável | Padrão | O que faz |
| --- | --- | --- |
| `BOTS` | 7 | quantos bots, de 0 a 9 |
| `MAX_JOGADORES` | 12 | limite de pessoas |
| `RITMO_BOTS` | 110 | velocidade dos bots em km/h |
| `MIRA_BOTS` | 1 | mira dos bots: 0 não atiram, 0.5 fáceis, 2 difíceis |
| `POMBAO` | 0 | frequência do pombo gigante, desligado por enquanto: 1 é o normal, 2 vem o dobro de vezes |
| `MINUTOS_DIA` | 10 | duração do dia completo |
| `GOOGLE_CLIENTE` | vazio | ID do cliente no Google. Vazio desliga o login |
| `BANCO` | `dados/contas.db` | arquivo das estatísticas. No Docker, `/app/dados/contas.db` |

## Onde mexer

- `src/sim/player.ts`: toda a física. Os números da sensação (gravidade, velocidade, pulo, mergulho, balanço, dash) ficam juntos em `T`.
- `src/sim/ouro.ts`: arma dourada. Quais manobras acendem, quantos tiros dura e quando apaga ficam em `OURO`.
- `src/sim/trilho.ts`: o caminho do trem, a velocidade dele (`TREM`) e o deslize no trilho (`DESLIZA`).
- `src/sim/moveis.ts`: medidas do vagão, do guindaste (`GUINDASTE`) e da obra (`OBRA`), e as contas de tudo que se mexe.
- `src/sim/marcos.ts`: lugar e medidas do relógio vazado (`RELOGIO`), das rodas-gigantes (`RODAS`, e `ESCALA` para o tamanho) e dos prédios furados (`FUROS`, `LARGO` e `ALTO`). Detalhes em `docs/marcos.md`.
- `src/sim/noite.ts`: horas da noite, em que noite chove e as regras do raio (`RAIO`).
- `src/sim/luzes.ts`: onde fica cada poste e letreiro, e o que apaga a luz (`LUZ`).
- `src/sim/gerador.ts`: os quatro lugares do gerador, a vida dele e a onda do apagão (`GERADOR`).
- `src/sim/kinds.ts`: os bichos e os números do movimento (`MOVE`: alcance, pulo, parede, balanço), iguais para todos.
- `src/sim/hook.ts`: como o jogo escolhe o prédio da teia.
- `src/sim/city.ts`: a planta da cidade e onde ficam as correntes de ar (`DRAFT`). A força delas fica em `T`, no `player.ts`.
- `src/render/estilos.ts`: os estilos de prédio, com as cores, janelas, cornijas e nomes das lojas.
- `src/render/predios.ts`: monta a cidade, escolhe o estilo de cada bairro (`escolhe`) e decide o que é desenhado com detalhe.
- `src/render/calcada.ts`: calçadas, pracinhas, parques, árvores, postes, bancos e carros.
- `src/render/massa.ts`: o modelador das peças e o material pintado (tijolo, reboco, madeira, vidro com quarto atrás).
- `src/render/town.ts`: chão, carros andando, anúncios, céu, luz e a cidade de fundo.
- `src/render/luzes.ts`: luzes apagadas, apagão e vidros quebrados, como a placa de vídeo os vê. Quantos vidros e por quanto tempo ficam em `VIDRO`.
- `src/render/tempestade.ts`: chuva, clarão e raios. `src/render/gerador.ts`: a máquina no telhado.
- `src/render/trem.ts`, `src/render/trilhos.ts` e `src/render/obra.ts`: desenho do trem, do viaduto, e da obra com o guindaste. `src/render/formas.ts` tem as peças que eles usam.
- `src/render/relogio.ts`, `src/render/roda.ts` e `src/render/furos.ts`: desenho do relógio, da roda-gigante com as cabines, e do túnel dos prédios furados.
- `src/render/estouro.ts`: o estouro de pelos de quem é derrubado. Quantidade, força e tamanho ficam em `estoura`, e o jeito de voar em `VOO`.
- `src/sim/pombos.ts`: voo dos pombos comuns, com desvio de prédio. Vida e velocidade ficam em `POMBO`.
- `src/render/pombo.ts`: corpo e asas dos pombos, do comum e do gigante.
- `src/sim/pombao.ts` e `src/render/pombao.ts`: o pombo gigante. Vida, tempo e tamanho ficam em `GIANT`.
- `src/render/rua.ts` e `src/render/carros.ts`: mesas, bancos, árvores, postes e carros reagindo a quem passa.
- `src/render/drafts.ts`: desenho das correntes de ar (ventilador, riscos e folhas).
- `src/render/character.ts`: poses e animações.
- `src/render/looks.ts`: cores, roupas, textos dos bichos e elenco dos bots.
- `src/render/body.ts`: lê os modelos dos bichos e prende cada um no esqueleto do jogo.
- `src/render/clips.ts`: movimentos capturados de correr, andar e ficar parado (arquivo gerado, não editar na mão).
- `src/render/paint.ts`: troca a cor da roupa e do pelo na textura, para cada bot ter a sua.
- `src/render/fuzil.ts`: o fuzil, uma M4A1 modelada por código. `heads.ts` tem as ferramentas para juntar peças.
- `src/sim/combat.ts`: armas. Cadência, balas, pente, tempo de recarga, abertura, dano por distância e força da dourada ficam em `GUNS`.
- `src/sim/recarga.ts`: pente e recarga. `server/pente.ts` confere no servidor.
- `src/render/guns.ts`: encaixe dos modelos da SMG e da shotgun na mão.
- `server/room.ts`: a partida (vida, kills, bots, quem entra e sai).
- `server/noite.ts`: luzes apagadas, gerador, apagão, relâmpagos e raios, do lado do servidor.
- `server/nascer.ts`: de onde a pessoa cai do céu. Altura e velocidade ficam em `CEU`.
- `server/gunner.ts`: mira e rajadas dos bots.
- `server/contas.ts`, `server/google.ts`, `server/portaria.ts` e `src/conta.ts`: banco das estatísticas, conferência do login, pedidos do menu e a parte da tela.
- `src/net/protocol.ts`: o que o jogo e o servidor dizem um ao outro.
- `src/remote.ts`: como os outros aparecem na sua tela.
- `src/briga.ts`: regras de "sentir a briga": arco do tiro, subida do acerto, bala raspando, whoosh, vida baixa, mira que avisa, briga de longe, eco e fio. Distâncias e tempos ficam aqui.
- `src/audio.ts`: todos os sons. O volume das gravações novas fica em `GRAVADOS`, e o do eco em `ECO`.
- `docs/sons-fase-1/ouvir.html`: página para ouvir e escolher os sons da fase 1. As opções estão em `docs/sons-fase-1/opcoes`.
- `docs/sons-fase-2/ouvir.html`, `docs/sons-fase-3/ouvir.html` e `docs/sons-fase-4/ouvir.html`: o mesmo para os sons das fases 2, 3 e 4.
- `src/main.ts`: câmera, mira, comandos e painel.

`src/sim` não depende do visual, para os bots e o servidor online usarem as mesmas regras.

## Próximos passos

As quatro fases do plano do PVP estão prontas, e a 4, com os sons já escolhidos, espera a opinião da pessoa. O prédio em obra fica: `docs/plano-pvp.md`. O Pombão está desligado, e a pessoa vai terminar depois. As correntes de ar estão prontas: como funcionam e como ajustar está em `docs/correntes-de-ar.md`. Toldo, Pombão e rua que reage: `docs/toldo-pombao-e-rua.md`.

As decisões já tomadas e o jeito de testar estão em `CLAUDE.md`.
