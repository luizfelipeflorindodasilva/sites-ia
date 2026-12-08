# Sites com IA: 10 sites, um por tema dos vídeos de referência

Os vídeos de referência estão em `D:\reels-analise\videos`, e os painéis de quadros em `D:\reels-analise\quadros`.

## Regras do projeto
- **Tokens:** no máximo **1 site por janela de 5 h**, deixando sempre ~20% de reserva. Se a janela acabar no meio, pare num ponto salvo e anote em `PROGRESSO.md`.
- **Ordem de cada site:**
  1. plano curto;
  2. imagens no Higgsfield;
  3. código;
  4. print para o usuário aprovar;
  5. commit.
- **Imagens:** **sem Higgsfield**, porque o usuário não tem plano pago (05/12). Os sites 2, 4, 5, 6, 7 e 9 usam só código: Three.js, shaders e GSAP. Os sites 1, 3, 8 e 10 precisam de fotos geradas por IA grátis (Pollinations, sem chave), e isso só com o OK do usuário.
- **Ordem nova:** primeiro os sites só de código (2, 7, 6, 9, 4, 5), depois os que têm fotos (1, 3, 8, 10).
- **Tecnologia:** HTML, CSS e JS puros, ou Vite com Three.js/GSAP quando precisar de 3D. Cada site fica na sua pasta (`01-bebidas/`, `02-...`).
- **Publicação:** nada vai para a internet sem OK. A hospedagem gratuita (Cloudflare Pages) só entra quando o usuário pedir.
- **PC:** siga as regras de `D:\radar-projetos\RECURSOS.md`.
- **Idioma:** responda sempre em português do Brasil, sem nenhuma frase em inglês. Os textos dos sites também ficam em português.

## Entrega de cada site (obrigatória)
1. Render 3D realista no Blender (Cycles na GPU), até ~80% da máquina.
2. Análise crítica com IA, aplicando as correções.
3. Publicação no GitHub (este repositório) e no Netlify (um site por pasta).
4. **Vídeo de demonstração** de 1920×1080 com legendas e capa, no modelo do Pomar Vivo, feito com `ferramentas/gravar_demo.py`.
5. Rascunho do post do LinkedIn em `D:\linkedin-carreira\posts\`. Ele só é publicado com o OK do usuário.

## Os 10 sites
| # | Tema | Referência | Efeito principal |
|---|---|---|---|
| 1 | Bebidas que trocam de sabor | @srii_tech | Arrastar para o lado troca o sabor, a cor do fundo e as frutas que flutuam |
| 2 | Cartão de banco 3D | @prisma (SORA) | O cartão gira e muda de material conforme a página rola |
| 3 | Marca de streetwear com personagem | @prisma (SSED) | Personagem em destaque, texto gigante atrás e efeito no mouse |
| 4 | Estúdio criativo com esfera 3D | @bachynskyi (Studio On) | Esfera que se parte e reage ao mouse |
| 5 | App "fluido" | @bachynskyi (fluidly) | Objeto de líquido/vidro animado |
| 6 | Marca de tecnologia com partículas | @bachynskyi (OQO) | Forma feita de partículas que se mexem |
| 7 | IA de visão | @bachynskyi (Omni Vision) | Olho 3D que segue o mouse |
| 8 | Agência de agentes de IA | @jorgedaweb | Seletor de paleta que troca as cores do site ao vivo |
| 9 | Fintech com globo | @jorgedaweb (Build Smarter) | Globo 3D com rotas iluminadas |
| 10 | Saúde com IA | @jorgedaweb (ADA) | Celular em destaque, gradiente quente e cards animados |

## Temas novos dos sites 6 a 10 (08/12/2026)
Os temas mudaram depois da análise de engajamento (`D:\linkedin-carreira\analise-engajamento-2026-12-08.md`). Agora são **produtos do dia a dia, com cara de comercial 3D**, como o suco do Pomar Vivo. Cada site mantém o efeito principal da pasta original.

| Ordem | Pasta original | Tema novo | Efeito 3D |
|---|---|---|---|
| Site 6 | 03 (streetwear) | **Tênis**: lançamento de sneaker | O tênis gira e se desmonta em camadas (sola, entressola, cabedal, cadarço) com a rolagem, e troca de colorway |
| Site 7 | 05 (fluido) | **Perfume**: frasco de vidro | Líquido com refração dentro do vidro, que balança com o mouse, e gotas e flores que trocam a cada fragrância |
| Site 8 | 08 (seletor de paleta) | **Fone de ouvido**: configurador | Fone que gira, com cores e materiais trocados ao vivo e "explosão" das peças |
| Site 9 | 01 (bebidas) | **Café especial** | O grão se abre, o café cai na xícara com vapor e crema, e a origem troca com o arraste |
| Site 10 | 10 (saúde) | **Smartwatch** de saúde | Relógio em destaque, com pulseiras que trocam e cards de batimento e sono animados |

## Progresso
Fica em `PROGRESSO.md`: um item por site, com status, data e o que falta.
