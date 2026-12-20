# Login com Google e estatísticas

Pedido pela pessoa em 2026-12-19, que escolheu a conta Google. O login é opcional: sem ele, o jogo funciona como antes. Esta é a etapa 1. Faltam o rank geral e os extras (por arma, por bicho, sequência).

## O que a pessoa precisa fazer para ligar

Sem estes passos, o menu não mostra nada de login.

### 1. Criar o cadastro no Google (grátis)

1. Abrir `https://console.cloud.google.com` e criar um projeto, por exemplo "Bichos no Ar".
2. Procurar "Google Auth Platform" e preencher nome do app e email de contato. Em público, escolher **Externo**.
3. Em "Clientes", criar um cliente do tipo **Aplicativo da Web**.
4. Em "Origens JavaScript autorizadas", pôr o endereço do jogo com `https://`, sem barra no fim. Para testar no computador, pôr também `http://localhost` e `http://localhost:5174`.
5. Não precisa de URI de redirecionamento nem da chave secreta.
6. Copiar o **ID do cliente**, que termina em `.apps.googleusercontent.com`. Ele não é segredo.
7. Em "Público-alvo", publicar o app. Em modo de teste, só entra quem estiver na lista de testadores.

### 2. Easypanel

1. No serviço do jogo, em "Mounts", criar um **Volume** com caminho `/app/dados`. **Sem ele, cada deploy apaga todas as contas.**
2. Em "Environment", pôr `GOOGLE_CLIENTE=` seguido do ID do cliente.
3. Fazer o deploy, entrar na conta, jogar um pouco, fazer **outro deploy** e conferir se os números continuam lá.

### 3. No computador, se quiser testar

Criar um arquivo `.env` na pasta do projeto com `GOOGLE_CLIENTE=...` e reiniciar o servidor. O banco fica em `dados/contas.db`. Nem o `.env` nem a pasta `dados` vão para o GitHub.

## O que é guardado

- O número da conta Google, o último nome usado no jogo, kills em gente, kills em bots, mortes e segundos jogados. Email, nome e foto do Google **não** são guardados.
- "Apagar conta", no menu, apaga tudo na hora. A cópia de segurança se atualiza em até um dia.
- Kill em si mesmo, com duas abas na mesma conta, não conta. Raio conta como morte.

## Como funciona

- `src/conta.ts`: a parte do menu. O botão e a janela são do Google.
- `server/google.ts`: confere a assinatura do bilhete, para quem ele foi feito e se venceu.
- `server/portaria.ts`: os pedidos em `/conta` e o cookie, que o JavaScript da página não lê e vale 180 dias.
- `server/contas.ts`: o banco SQLite, que já vem no Node. A partida soma na memória e grava a cada 15 segundos, quando alguém com conta sai e ao desligar. Queda brusca perde no máximo os últimos 15 segundos.
- `server/room.ts` só avisa o `Placar`, e não sabe que existe banco. Se o banco falhar, o jogo continua.
- Entrar na conta com a partida aberta vale na hora, sem cair da sala: o menu manda a identificação da aba.
- Cópia inteira em `contas.db.copia`, ao ligar e a cada 24 horas. Para voltar a ela: desligar o jogo, apagar `contas.db-wal` e `contas.db-shm`, e pôr a cópia no lugar de `contas.db`. Como ela mora no mesmo volume, vale também agendar a cópia do volume no Easypanel.
- O Node 22 ainda chama o SQLite dele de experimental, e por isso aparece um aviso ao ligar. Antes de trocar de versão do Node, rodar `npm test`.

| Variável | Padrão | O que faz |
| --- | --- | --- |
| `GOOGLE_CLIENTE` | vazio | ID do cliente no Google. Vazio desliga o login |
| `BANCO` | `dados/contas.db` (`/app/dados/contas.db` no Docker) | onde fica o arquivo |

## O que ainda não foi testado

O login de verdade, com uma conta Google, depende do cadastro acima. Os testes (`tests/conta.test.ts`) usam bilhetes assinados por uma chave de mentira. O volume do Easypanel também só dá para conferir na VPS.
