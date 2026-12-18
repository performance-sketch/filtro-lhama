# Filtro Lhama 🦙

Filtro de câmera no navegador: uma máscara de lhama presa à malha do rosto. Só os seus olhos aparecem, e o resto do rosto vira lhama, com focinho, orelhas 3D e topete.

- **Abrir:** https://performance-sketch.github.io/filtro-lhama/ (precisa de HTTPS para usar a câmera)
- **Como usar:** toque em "Abrir câmera" e depois no botão branco para tirar a foto. Em seguida use "Compartilhar" (no celular abre o Instagram e outros apps) ou "Baixar". A foto sai em 9:16, o formato dos Stories.
- **Usar uma foto:** aplica o filtro numa imagem da galeria.

## Como funciona
- `app.js`: rastreia o rosto com o MediaPipe Face Landmarker (468 pontos). A malha canônica (`face_model.json`, com UVs e triângulos do MediaPipe) é deformada a cada quadro (focinho para frente, contorno e testa para fora) e desenhada com three.js.
- A textura da lhama é pintada no código, no espaço UV da malha (`pintaLhama`). Os olhos são buracos na textura.
- Orelhas e topete são peças 3D presas à cabeça (base formada por direita/cima/frente do rosto).
- Teste sem câmera: `index.html?foto=URL_DA_IMAGEM` (e `&cpu=1` para forçar CPU).

O Instagram não aceita mais filtros de terceiros desde o fim do Meta Spark (jan/2025), por isso o filtro roda na web.
