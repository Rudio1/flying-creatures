# Relógio vazado, rodas-gigantes e prédios furados

Pedidos pela pessoa em 2026-12-19: coisas no mapa que ajudem a se mover e a se esconder no ar, **sem mudar nada na movimentação**. Nada daqui empurra, puxa ou acelera ninguém. Feito por código, no estilo da cidade, sem Tripo e sem som novo.

Regras e medidas em `src/sim/marcos.ts`. Testes em `tests/marcos.test.ts`.

## Relógio

- Em cima do prédio de (-68, 56), de frente para o norte. O vão tem 21 m de largura. Medidas em `RELOGIO`.
- Marca a hora do jogo. A sala manda `pulo` e `day`, e `HORAS` é a mesma tabela do céu. Há teste para isso.
- Aro, ponteiros, miolo, pé, ombros e orelhas seguram bala, bicho e fio. Os quatro tirantes finos são só desenho.
- Dá para ficar de pé em cima do aro, num lugar bem exposto. Bot e gerador não ficam naquele telhado.
- Visto por trás, ele gira ao contrário, porque é vazado.

## Rodas-gigantes

- São duas, nas praças de `RODAS`: (136, -136) e (-136, 68). Chegaram a ser quatro, e a pessoa pediu para deixar só duas (2026-12-19). Também cabem em (0, 204) e (204, 136).
- Vão de uns 13 a uns 119 m de altura, mais altas que qualquer prédio. A primeira versão tinha uma só, até 79 m, e a pessoa não a encontrou no mapa (2026-12-19).
- O tamanho sai de `ESCALA`, que aumenta tudo do `MOLDE` de uma vez, na física e no desenho. Há pelo menos 4 m até os prédios e o trem, e há teste para isso.
- Uma volta a cada 96 segundos, e doze cabines com a cabeça dos quatro bichos. Dá para subir de cabine até o alto.
- Aros, cabines, miolo, eixo e pernas seguram tudo. Raios, travessas, fios e orelhas são só desenho: dá para voar no meio deles.
- As cabines carregam quem pousa no teto, como o trem. O aro arrasta quem está em cima, mas não vira `p.base`.

## Prédios furados

- São 29 prédios em 16 quadras, em `FUROS`. Quando a quadra tem dois prédios, os dois são furados na mesma altura, alinhados.
- Cada furo tem pelo menos 21 m de largura e 20,5 m de altura (`LARGO` e `ALTO`), e fica no alto do prédio, com um andar em cima. No par, quem manda é o prédio mais baixo. A primeira versão tinha oito, menores e mais embaixo, e a pessoa pediu maiores, mais altos e em mais prédios.
- Só cabe em prédio largo: os de 16 a 19 m dos dois lados não têm espaço.
- O furo cai nas emendas das janelas. Por isso `GRADE` precisa continuar igual aos números de `estilos.ts`.
- `city.boxes` guarda o prédio inteiro, para a planta não mudar. Quem bate e atira usa as `partes`, que estão em `city.cells` e apontam para o prédio por `mae`.
- O teto do furo é uma laje fina. Em `collide`, quem bate nela por baixo para ali, em vez de sair pelo telhado, e há teste para isso.

## Bots

Só grudam em prédio: podem passar pelos túneis, mas não usam o relógio nem as rodas, só desviam. Perto de uma roda, ficam um pouco mais lentos (uns 33 em vez de 34,3 m/s) e gastam mais processamento do servidor: com oito bots ali, uns 130 ms por segundo de jogo, contra uns 60 antes de tudo isto.

## O que só a pessoa consegue julgar

- Se as aberturas estão de bom tamanho na velocidade do jogo.
- Se as rodas estão grandes o bastante e se giram no ritmo certo.
- Se alguém vai acampar dentro dos túneis ou em cima do relógio.
- Se os modelos agradam.
