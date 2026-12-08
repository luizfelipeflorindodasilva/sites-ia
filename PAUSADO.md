# Andamento (retomado em 06/12/2026)

O usuário pediu para retomar: fazer todos os sites no nível do Órbita e postar um de cada tema (o post de cada um só sai com OK).

**Onde está**
- **Site 2 (Órbita):** pronto. Publicado no Netlify, no GitHub e no LinkedIn em 06/12.
- **Site 7 (Íris, olho de IA):** pronto. Publicado no Netlify, no GitHub e no LinkedIn em 06/12, com uma grade de 17×13 olhares.
  - Script: `07-olho-ia/blender/olho.py`, com 3 modos × 221 olhares (render só do recorte do globo).
- **Site 6 (Nexo, nanopartículas):** refeito em tempo real (WebGL2 + sprite do Blender, 4 tons por etapa) porque a versão em quadros parecia travada. Republicado no Netlify, no GitHub e no LinkedIn em 06/12.
- **Site 9 (Rota, globo de fintech):** pronto e publicado no GitHub Pages em 06/12 (https://luizfelipeflorindodasilva.github.io/sites-ia/09-globo-fintech/). Postado no LinkedIn em 06/12.
- **Site 4 (Lasca, estúdio com esfera de lascas):** refeita em 08/12 como cena do Cycles recriada em tempo real (`motor.js` + `ambiente.png`), sem vídeo, e publicada no GitHub Pages (https://luizfelipeflorindodasilva.github.io/sites-ia/04-estudio-esfera/). Faltam o vídeo de demonstração novo e o post do LinkedIn, que só sai com o OK do usuário (`D:\linkedin-carreira\posts6-12-07-lasca-estudio.md`).
- **Site 6 da série (Passo, tênis; pasta 03):** pronto e publicado no GitHub Pages em 08/12 (https://luizfelipeflorindodasilva.github.io/sites-ia/03-tenis/). Vídeo 4:5 em `03-tenis/demo/passo-demo-linkedin.mp4`; post em `D:\linkedin-carreira\posts6-12-09-passo-tenis.md`, aguardando OK.
- **Próximos da fila:** 5, depois 1, 3, 8 e 10 (todos com render no Blender e animação em tempo real).
- **Hospedagem:** os créditos do Netlify do mês acabaram (28 restantes até 26/12, e cada publicação gasta 15). Até lá, publique só pelo GitHub Pages: basta dar `git push`.

**Como retomar**
1. Leia `PLANO.md`, a seção "Entrega de cada site".
2. Siga o processo do site 2 e do site 7:
   - script do Blender;
   - `ferramentas/prints.py`;
   - `gravar_demo.py`, que agora aceita um cursor animado;
   - `montar_demo.py`.
