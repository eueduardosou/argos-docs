---
layout: home

hero:
  name: "Argos"
  text: "Sua casa sob olhar atento."
  tagline: "Documentação técnica completa: arquitetura multi-cloud, engenharia reversa TUTK ARM64, streaming 1080p zero-reencode, Angular 21 Zoneless, .NET 9 Ports & Adapters, TDD (73/73) e CI/CD automatizado."
  image:
    src: /icons/icon-512.png
    alt: Argos App Icon
  actions:
    - theme: brand
      text: Explorar Arquitetura
      link: /00-arquitetura
    - theme: alt
      text: Funções, Módulos & Libs
      link: /referencia/funcoes-e-libs
    - theme: alt
      text: Streaming 1080p & Engenharia Reversa
      link: /09-streaming-transcode-e-ios-mse

features:
  - title: Arquitetura Híbrida & Ports & Adapters
    details: Angular 21 Zoneless (Firebase Hosting) + API .NET 9 (Cloud Run) + Bridge Python ARM64 (go2rtc + plugin TUTK opcional) + Amazon Rekognition & Bedrock.
  - title: Streaming 1080p Zero-Reencode & WebRTC-First
    details: Pipeline H.264 pass-through (-c:v copy) com WebRTC prioritário, fallback MSE/ManagedMediaSource no iOS em 2.5s, H264KeyframeGate (SPS+PPS+IDR) e fila bounded.
  - title: Engenharia Reversa & Hub Multi-Câmeras
    details: Descoberta da polaridade 0x719 na Motorola MDY2500 (destravando 1080p), isolamento das .so Android ARM64 Bionic e provisionamento dinâmico go2rtc (Tapo, Intelbras, Hikvision, ONVIF).
  - title: Qualidade, FinOps & CI/CD Automatizado
    details: 73/73 testes automatizados (Vitest, xUnit, unittest, Playwright 1440×900 & 430×932 com CLS = 0.000), OIDC sem chaves JSON, ambiente Dev $0/mês e atualização de docs via Amazon Bedrock.
---
