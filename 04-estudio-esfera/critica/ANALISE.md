# Análise crítica: Lasca (site 4)

Referência: reel "Studio On" (fundo rosa-claro, esfera vermelha feita de placas que se soltam e bolas pretas brilhantes). Desde o início, tudo foi feito em tempo real na GPU, com a luz vinda do Blender.

| # | Problema encontrado | Correção |
|---|---|---|
| 1 | Era preciso partir a esfera em cacos irregulares, sem um modelo pesado | Voronoi esférico de 420 células gerado em Python (`blender/lascas.py`, 75 KB). O site monta as peças 3D (face, laterais e fundo) ao carregar |
| 2 | A fonte Syne é muito larga, e os títulos eram cortados ("movimen…", "Desmont…") | Títulos menores no PC e no celular |
| 3 | O título da abertura invadia a esfera | Título menor e esfera mais à direita |
| 4 | Na etapa 1 a explosão era grande demais e cobria metade da tela | Abertura de 45% para 30% e lascas viajando menos |
| 5 | No final, a esfera ficava atrás do texto do contato | Esfera menor e no alto, e o texto embaixo |
| 6 | No celular a esfera saía da tela, e as seções com lista ficavam mais altas que a tela, dessincronizando a rolagem | Esfera menor e acima do texto, e cada seção com exatamente uma tela de altura |
| 7 | No celular não há mouse, então a esfera ficava parada | Um "cursor invisível" passeia pela esfera e vai levantando as lascas |
| 8 | Engasgo no celular: 5% dos quadros passavam de 16,7 ms (com o processador 4× mais lento) | O estilo da página só muda quando a cor muda, e a bola do celular ficou mais leve. Resultado: 5,7 ms de mediana e 7,3 ms nos 5% piores. No PC em 4K, 0,8 ms |
