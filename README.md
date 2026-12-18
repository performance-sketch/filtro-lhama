# Filtro Lhama 🦙

Filtro de câmera no navegador: uma máscara de lhama presa à malha do rosto. Só os seus olhos aparecem, e o resto do rosto vira lhama, com focinho, orelhas 3D e topete.

- **Abrir:** https://performance-sketch.github.io/filtro-lhama/ (precisa de HTTPS para usar a câmera)
- **Como usar:** toque em "Abrir câmera" e depois no botão branco para tirar a foto. Em seguida use "Compartilhar" (no celular abre o Instagram e outros apps) ou "Baixar". A foto sai em 9:16, o formato dos Stories.
- **Usar uma foto:** aplica o filtro numa imagem da galeria.

## Lives no OBS Studio
Use o modo OBS: **https://performance-sketch.github.io/filtro-lhama/?obs=1** (sem botões, câmera direto, imagem 16:9 sem espelhar).

**Opção A, Fonte de Navegador (melhor):**
1. Feche o OBS. Clique com o botão direito no atalho do OBS → Propriedades → em **Destino**, depois das aspas, acrescente:
   ` --enable-media-stream --use-fake-ui-for-media-stream`
2. Abra o OBS por esse atalho. Remova ou oculte a fonte "Dispositivo de captura de vídeo" (a webcam só pode ser usada por um programa de cada vez).
3. Fontes → **+** → **Navegador** → URL acima, largura 1920, altura 1080, e marque "Desligar fonte quando não estiver visível".

**Opção B, Captura de janela (se a A não abrir a câmera):**
1. Abra o link acima no Chrome ou no Edge e deixe a janela maximizada (F11 para tela cheia).
2. No OBS: Fontes → **+** → **Captura de janela** → escolha a janela do navegador.

## Como funciona
- A arte da lhama (`assets/lhama.png`) foi gerada por IA e "vestida" na malha do rosto do MediaPipe (468 pontos): `assets/lhama_uv.json` guarda as coordenadas de textura (calculadas por thin-plate spline a partir de ~38 pontos marcados na arte) e mais 3 anéis em volta do rosto (orelhas, topete, pescoço), com os fatores em `assets/fatores.json`.
- Os olhos da pessoa são recortes do próprio vídeo desenhados por cima, e uma esfera atrás cobre cabelo e laterais.
- Teste sem câmera: `index.html?foto=URL_DA_IMAGEM&cpu=1`.
