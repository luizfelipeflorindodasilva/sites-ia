# Análise crítica: Nexo (site 6)

| # | Problema encontrado | Correção |
|---|---|---|
| 1 | O DNA aparecia como uma bola: o giro vertical apontava a hélice para a câmera | As formas passaram a girar no próprio eixo longo |
| 2 | No meio das transições, a nuvem se espalhava demais e saía do quadro | Curva e expansão das trajetórias reduzidas pela metade |
| 3 | As contas eram pequenas e foscas, com pouco brilho de vidro | Contas maiores (16 mil), com rugosidade de 0,06, verniz e luz principal mais forte |
| 4 | O anel encostava na borda do quadro | Raio do anel reduzido |
| 5 | Ao rolar, os textos da abertura passavam por cima das partículas | Eles somem no primeiro terço da rolagem |
| 6 | O contador "16.000 partículas" cruzava o título das seções | Ele só aparece na abertura |
| 7 | No celular, a citação encostava no cabeçalho e a cápsula era cortada | Citação embaixo e cápsula em 104% da largura |

## Versão 2: tempo real (06/12/2026)

O usuário achou a animação travada na primeira versão. Com 241 quadros, cada quadro deslocava as contas demais, e a mistura entre dois quadros vizinhos gerava "fantasmas" em vez de movimento. Ele também pediu mais tons de cor.

| # | Problema encontrado | Correção |
|---|---|---|
| 8 | Animação travada: a sequência de quadros tinha passos grandes entre um quadro e outro | As 16 mil contas passaram a ser calculadas na GPU (WebGL2) a cada quadro de tela, com a mesma matemática do script do Blender. O movimento é contínuo em qualquer velocidade de rolagem |
| 9 | Perder o visual do Cycles | A conta de vidro continua vindo do Blender: um sprite com luz difusa, brilho e máscara separados em canais, tingido na GPU |
| 10 | Tudo em um só tom de verde | Cada etapa tem uma paleta de 4 tons (verde-água, coral, violeta, âmbar e todas juntas no final). A cor muda junto com cada partícula, no tempo dela |
| 11 | Reflexo de baixo da conta parecia uma "boca" | A luz rebatida não aparece mais no brilho, e a luz principal ficou maior e mais suave |
| 12 | Peso no celular: os 241 quadros somavam 30 MB | O site agora carrega 9 KB de textura. No celular usa 9 mil contas, ignora o toque ao rolar e gasta ~4 ms por quadro mesmo com o processador 4× mais lento (o limite para 60 qps é 16,7 ms) |
