# 05 — Guia de Infraestrutura e Custos no Google Cloud (US$ 300 Trial)

Este guia foi escrito para você **estudar e dominar cada peça do Google Cloud** usada no projeto, sem assumir conhecimento prévio de GCP.

---

## 1. Mapa dos Serviços GCP que Vamos Usar

### 1.1. Firebase Hosting (Frontend Angular PWA)
- **O que é:** CDN global do Google para arquivos estáticos (HTML, CSS, JS, manifest, service worker) com certificado HTTPS automático (`https://<projeto>.web.app`).
- **Por que usar:** Deploy em 1 comando (`firebase deploy`), cache global e HTTPS obrigatório para instalar PWA e receber Web Push no iPhone.
- **Custo:** **US$ 0/mês** (free tier: 10 GB armazenamento + 360 MB/dia transferência).

### 1.2. Cloud Run (Backend .NET 9)
- **O que é:** Executa containers Docker sem gerenciar servidores. Quando ninguém usa o app, ele **escala para 0 instâncias** (custo zero); quando chega uma requisição, sobe em ~300–800 ms.
- **Por que usar:** Perfeito para nossa API `.NET 9` (auth, presets, timeline de eventos, Web Push, Alexa).
- **Custo:** **US$ 0/mês** (free tier permanente: 2 milhões de requests + 180k vCPU-s/mês).

### 1.3. Cloud Firestore (Banco de Dados NoSQL)
- **O que é:** Banco de documentos JSON gerenciado, sem servidor, com SDK oficial `.NET`.
- **Coleções que criaremos:**
  - `presets/{slot}` — nome e posição dos presets de PTZ.
  - `events/{eventId}` — eventos de IA (timestamp, labels YOLO, resumo Gemini, caminhos GCS).
  - `push_subscriptions/{id}` — inscrições Web Push dos seus dispositivos.
- **Custo:** **US$ 0/mês** (free tier permanente: 1 GiB, 50k leituras/dia, 20k escritas/dia).

### 1.4. GCP Secret Manager (Cofre de Segredos)
- **O que é:** Cofre criptografado para armazenar senhas e chaves (equivalente ao Azure Key Vault / AWS Secrets Manager).
- **Segredos que guardaremos:** `vsaas-email`, `vsaas-password`, `vapid-private-key`, `bridge-internal-secret`, `alexa-skill-secret`.
- **Custo:** **US$ 0/mês** (primeiras 6 versões de segredo ativas são gratuitas).

### 1.5. Cloud Storage / GCS (Snapshots e Clipes MP4 de 15s)
- **O que é:** Armazenamento de objetos (equivalente ao AWS S3).
- **Configuração de custo:** Bucket na região `us-central1` (Elegível ao Always Free de 5 GB) + **Regra de Lifecycle** apagando automaticamente clipes com mais de **30 dias**.
- **Custo:** **US$ 0/mês** (100 clipes/mês de ~2 MB = ~200 MB/mês).

### 1.6. Vertex AI / Gemini Flash (Descrição Inteligente de Alertas)
- **O que é:** API multimodal do Google no próprio GCP para analisar o snapshot JPEG e gerar o texto da notificação do iPhone.
- **Guardrail de custo:** Só é chamado **depois** do filtro local YOLO/ONNX detectar `person`/`pet` e respeitando cooldown de **45 segundos**.
- **Custo:** **< US$ 0,20/mês** para ~1.000 alertas/mês (coberto com sobra pelos US$ 300).

### 1.7. Compute Engine VM ARM64 (`t2a-standard-1`) — Onde Roda o TUTK Bridge
- **O que é:** Máquina virtual Linux ARM64 dedicada com **IP público fixo**.
- **Por que precisamos dela:**
  1. As bibliotecas `.so` extraídas do APK da Motorola são **ARM64**.
  2. O TUTK precisa de conexão **UDP persistente**; com IP público (sem o NAT duplo do Colima), a câmera negocia **P2P direto (`mode=0`)**, destravando o FPS máximo (15–20 fps) em vez do limite de `0.6 fps` do modo Relay.
  3. Roda `tutk-bridge` + `go2rtc` + `YOLO/ONNX` + `Caddy` (HTTPS automático via **DuckDNS**).
- **Custo:** **~US$ 25–28/mês** ligado 24/7 (~US$ 75–84 em 90 dias de trial, consumindo menos de 30% dos seus US$ 300!).

---

## 2. Guardrails de Custo (Obrigatoriamente Configurados Antes do Deploy)
1. **Billing Budget Alerts no GCP:** criar orçamento de **US$ 100** com alertas por e-mail em **25%**, **50%**, **80%** e **100%**.
2. **Lifecycle no GCS:** deletar objetos em `events/` automaticamente após **30 dias**.
3. **Cooldown na IA:** máximo 1 chamada Gemini Vision a cada 45s (~60/hora no pior cenário extremo).
4. **Portabilidade Pós-Trial:** após os 90 dias de trial, se quiser custo **US$ 0/mês**, basta desligar a VM `t2a` no GCP e rodar o mesmo `docker-compose` do `tutk-bridge` em um Mac/Raspberry Pi em casa (mantendo Firebase Hosting + Cloud Run + Firestore + GCS no Free Tier permanente do GCP).

---

## 3. Segurança de Rede na VM (Firewall GCP)
Apenas as portas estritamente necessárias ficam abertas na VM:
- **TCP `80` / `443`:** Caddy (emissão de certificado Let's Encrypt + WSS MSE / WebRTC signaling / API interna protegida por `X-Bridge-Secret`).
- **UDP `8555`:** WebRTC media (`go2rtc`).
- **TCP `8322`:** RTSPS (RTSP sobre TLS para Alexa).
- **SSH (`22`):** restrito via **IAP (Identity-Aware Proxy)** — sem abrir porta 22 para a internet (`0.0.0.0/0`).
