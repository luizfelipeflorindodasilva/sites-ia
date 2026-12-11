# Sites com IA: 10 conceitos de design com render 3D realista

São 10 sites conceito, cada um com um estilo de design diferente. Todos foram feitos com IA (Claude) e com render 3D no Blender (Cycles), num PC comum: GTX 1660 com 6 GB.

| # | Site | Estilo | Status |
|---|---|---|---|
| 02 | [Órbita: cartão de crédito](02-cartao-3d/) | Cartão de metal (cobre, cromo negro e titânio) que gira com a rolagem, 192 quadros por material e rolagem fluida | ✅ |
| 03 | [Passo: tênis escaneado](03-tenis/) | Par real escaneado por fotogrametria (modelo CC BY de Andre Bond Sr.), com os logos apagados da textura e do relevo no Blender. Desenhado em tempo real (WebGL2) com as fotos, relevo em 4K, sombra própria da luz principal, sombra de contato gerada no Blender Cycles e microdetalhe de fibra: gira, mostra a malha crua e troca de cor tingindo a foto no shader | ✅ |
| 04 | [Lasca: estúdio criativo](04-estudio-esfera/) | Esfera de 420 lascas em tempo real (WebGL2 + matcap do Blender) que se levantam com o mouse e se abrem com a rolagem, com uma paleta de 4 tons por etapa | ✅ |
| 06 | [Nexo: nanomedicina](06-particulas/) | 16 mil nanopartículas de vidro em tempo real (WebGL2 + sprite do Blender) que se reorganizam com a rolagem: cápsula, célula, DNA e anel, cada etapa com sua paleta | ✅ |
| 09 | [Rota: fintech global](09-globo-fintech/) | Globo de pontos em tempo real (WebGL2 + matcap do Blender), rotas que se desenham com a rolagem e uma paleta por etapa | ✅ |
| 07 | [Íris: IA de visão](07-olho-ia/) | Olho com pelagem e lente de câmera que segue o mouse (221 direções de olhar com mistura bilinear) e troca de espectro com a rolagem: visível, infravermelho e ultravioleta | ✅ |

## Como funciona
1. **Modelagem e render por código:** um script Python gera a cena no Blender (modelo, materiais PBR, luz de estúdio e câmera) e renderiza a sequência na GPU.
2. **Rolagem:** o site troca os quadros conforme a página rola, no estilo das páginas de produto da Apple.
3. **Análise crítica com IA:** cada site passa por uma revisão de design antes de ser publicado.

## Rodar localmente
```bash
python -m http.server 5510
# abra http://localhost:5510/02-cartao-3d/
```

Para refazer o render:
```bash
blender -b -P 02-cartao-3d/blender/cartao.py -- metal 96 02-cartao-3d/quadros/metal
```

*Marca fictícia, criada só para estudo de design.*
