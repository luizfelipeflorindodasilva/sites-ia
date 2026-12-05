# Análise crítica com IA: site 02 (Órbita)

| # | Problema encontrado | Correção |
|---|---|---|
| 1 | O reflexo da luz principal formava um **quadrado branco chapado** no cartão, logo na primeira tela, e parecia defeito. | A luz principal agora é grande, redonda e vem de cima, apontando para o cartão. O reflexo virou um degradê de estúdio. O render foi refeito por completo. |
| 2 | A primeira versão em 3D feito em código (Three.js) parecia "plástico de videogame". | Troca por uma sequência pré-renderizada no Blender (Cycles, 288 quadros) controlada pela rolagem. |
| 3 | Os cantos da geometria estavam quebrados, com degraus e uma linha diagonal no rosto do cartão. | O retângulo arredondado agora é montado por pontos, com espessura (solidify), borda chanfrada e normais endurecidas. |
| 4 | O metal escovado tinha um redemoinho radial artificial. | O anisotropia foi removida, e o metal ficou liso com verniz. |
| 5 | No hero, o título quebrava em 4 linhas, e o texto pequeno era difícil de ler. | Mais largura no hero, parágrafo maior (17 px) e mais contraste. |
| 6 | O cartão ficava pequeno em tela cheia, com a sombra longe demais. | Cartão em 60vw (máx. 1100 px) e sombra mais próxima. |
| 7 | O layout se sobrepunha em telas médias (800 a 1100 px). | Abaixo de 1100 px, o layout empilha: o cartão fica em cima e o texto embaixo. |
