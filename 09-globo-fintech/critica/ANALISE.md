# Análise crítica: Rota (site 9)

Referência: reel "Build a Smarter Financial Future" (fundo pink com globo escuro e pontos brilhantes, e uma variante vermelha e amarela). A lição do site 6 foi aplicada desde o início: o movimento é calculado em tempo real na GPU, e o Blender fornece a luz e o vidro.

| # | Problema encontrado | Correção |
|---|---|---|
| 1 | Sem base de mapas instalada, e baixar arquivos externos exigiria autorização | Continentes desenhados como polígonos de longitude e latitude (`blender/mapa.py`), suficientes para um globo de pontos a cada 1,3° |
| 2 | A baía de Hudson saiu como um "laço" (polígono cruzado) | Costa simplificada e a baía recortada como água |
| 3 | Conflito de precisão do `uTempo` entre os shaders (as rotas não apareciam) | Os dois shaders passaram a usar `highp` |
| 4 | Os reflexos do vidro viravam "manchas brancas" sobre os continentes | Brilho do matcap desfocado e reduzido à metade |
| 5 | Entre o amarelo e o violeta o fundo ficava marrom (mistura em RGB) | O fundo gira pelo círculo de cores em HSL: pink, laranja, amarelo, magenta, violeta, azul e preto, sempre saturado |
| 6 | No celular o globo da abertura encostava no rótulo, e o do final ficava baixo | Globo menor e mais alto na abertura, e mais alto no final |
| 7 | No final, o globo passava atrás do botão | Globo mais baixo, como um horizonte, e o texto mais alto |
| 8 | Peso e fluidez | Site com 3 arquivos (~110 KB). Cada quadro custa 0,9 ms no PC em 4K e 5,3 ms no celular simulado com o processador 4× mais lento (o limite para 60 qps é 16,7 ms) |
