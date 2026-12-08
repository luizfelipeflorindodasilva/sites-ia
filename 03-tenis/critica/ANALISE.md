# Análise crítica: Passo (site 6 de 10)

**Tema:** lançamento de um tênis de corrida, fictício. O tênis foi modelado por código no Blender e é desenhado em tempo real com WebGL2. A rolagem gira o tênis, troca as cores e o desmonta em 6 peças.

O tema foi escolhido depois da análise de engajamento de 08/12: produto do dia a dia, como o suco do Pomar Vivo.

| # | Problema encontrado | Correção |
|---|---|---|
| 1 | Na v1, o tênis parecia um sapato de boliche: bico chato e comprido, gola baixa e faixa lateral em forma de taco | Bico mais baixo e estreito, corte do tornozelo na gola, painel traseiro em onda e entressola com "lábio" subindo no calcanhar |
| 2 | A língua saía para trás como uma tábua (pior no close da etapa 4) | Língua mais estreita, encaixada na garganta, com ponta arredondada e mais grossa no alto |
| 3 | Pontas soltas do cadarço pareciam fios esticados | Retiradas |
| 4 | O filete paralelo ao painel ficava serrilhado (máscara fina demais para a malha) | Retirado; a borda dos recortes ganhou escurecimento e costura no shader |
| 5 | Etapas 1 e 2: o tênis era cortado na borda da tela | Enquadramento mais aberto (H 0,52 → 0,66) |
| 6 | Na etapa final, o tênis ficava atrás do título | O tênis subiu para a metade de cima, e o texto ficou embaixo |
| 7 | Desmontado: as peças se amontoavam e as etiquetas se sobrepunham | Mais distância vertical entre as peças, vista mais de lado, e os recortes sobem em vez de só "estufar" |
| 8 | No celular, o tênis saía da tela pelos lados | Enquadramento próprio do celular, com o tênis acima do texto |
| 10 | Pedido do usuário: deixar parecido com um tênis famoso, sem o logo | Releitura do estilo "runner com bolha de ar": janela de ar transparente no calcanhar (dá para ver através dela), proteção baixa e biqueira em camurça, painéis em camadas e realces numa cor forte. Nenhum logo nem elemento registrado (swoosh, listras etc.) |
| 11 | Pela janela aparecia o forro escuro e listrado de dentro da sola | Parede interna de espuma clara atrás da bolha |
| 12 | A camurça brilhava com pontinhos (ruído fino demais + verniz) | Camurça fosca, com o relevo sumindo de longe |
| 9 | Cores do vídeo: a troca pelo botão era seca | A paleta desliza no tempo (cerca de 0,1 s) |

## Desempenho
- 1920×1080 no Chromium com janela (GTX 1660): mediana de 16,7 ms por quadro durante a rolagem inteira, com 1 quadro acima de 20 ms (o primeiro, ao compilar).
- A malha tem 70 mil vértices e 135 mil triângulos (2,6 MB). O site baixa a resolução sozinho se o computador não der conta. Sem 3D, mostra a imagem renderizada no Cycles (`poster.webp`).

## O que ficou de fora
- Laço do cadarço (o laço amarrado) e o logotipo na lateral.
- Textura de tricô com mapa de normais real: hoje ela é procedural no shader.
