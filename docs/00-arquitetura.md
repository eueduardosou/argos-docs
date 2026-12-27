# 00 — Arquitetura do MotoCam Studio

Este documento explica a arquitetura ponta a ponta do **MotoCam Studio**, um substituto moderno em **PWA (Angular)** + **Google Cloud (.NET + Python)** + **Alexa** para o aplicativo proprietário `hellosecurity-DIY` da câmera **Motorola MDY2500** (firmware `2.0.7.9`).

---

## 1. O Problema que Estamos Resolvendo
A partir da engenharia reversa do aplicativo `hellosecurity-DIY` (`com.motorola.hellosecurity_DIY`) e de testes ao vivo na câmera:
- A câmera **não** expõe RTSP, ONVIF ou servidor HTTP na rede local (todas as portas TCP comuns estão fechadas).
- Ela utiliza o protocolo proprietário **ThroughTek (TUTK) IOTC/AVAPI** sobre UDP, autenticado via **VSaaS v3** (`https://vsaas.mdx-motorolasecurity.com` + `https://vsaas-gateway.kalayservice.com`).
- O vídeo H.264 entregue pela câmera **não** possui criptografia proprietária adicional (NAL units Annex-B padrão), o que nos permite retransmitir para **WebRTC / MSE / RTSPS** com latência mínima e rodar **IA moderna** nos frames.

---

## 2. Diagrama de Arquitetura (Google Cloud Híbrido)

```mermaid
flowchart LR
    subgraph Client["Clientes"]
        PWA["iPhone / Desktop\nAngular 21 PWA\n(Firebase Hosting)"]
        Alexa["Amazon Alexa\nEcho Show / Fire TV"]
    end

    subgraph GCP_Serverless["Google Cloud Serverless (Free Tier)"]
        API["API .NET 9\n(Cloud Run)"]
        FS["Cloud Firestore\n(Eventos, Presets, Push)"]
        SM["Secret Manager\n(VSaaS, VAPID, JWT)"]
        GCS["Cloud Storage\n(Snapshots + Clipes 15s)"]
        Gemini["Vertex AI / Gemini Flash\n(Descrição inteligente)"]
    end

    subgraph GCP_VM["Compute Engine ARM64 (t2a-standard-1)"]
        Caddy["Caddy HTTPS/TLS\n(DuckDNS + Let's Encrypt)"]
        Go2RTC["go2rtc\n(WebRTC, MSE, RTSPS)"]
        Bridge["Python TUTK Bridge\n(.so ARM64 + Áudio 2-vias)"]
        AI["Worker IA Borda\n(YOLO/ONNX + Ring-Buffer 5s)"]
    end

    subgraph AWS["AWS Lambda (Free Tier)"]
        Skill["Alexa Smart Home Skill v3"]
    end

    Cam["Motorola MDY2500\n(Wi-Fi 2.4 GHz)"]

    PWA -->|HTTPS REST / JWT| API
    PWA -->|WSS MSE / WebRTC + Mic| Caddy
    Caddy --> Go2RTC
    API --> FS
    API --> SM
    API --> GCS
    API --> Gemini
    API -->|HTTPS interno + API Key| Bridge
    Bridge -->|H.264 + Áudio| Go2RTC
    Bridge -->|Keyframes + Ring-Buffer| AI
    AI -->|Webhook Evento + Clipe/Snapshot| API
    Bridge <-->|TUTK UDP P2P Direto| Cam
    Alexa --> Skill
    Skill -->|HTTPS| API
    Alexa -->|RTSPS| Caddy
```

---

## 3. Papel de Cada Camada

| Camada | Tecnologia | Responsabilidade | Por que esta tecnologia? |
| --- | --- | --- | --- |
| **Design System** | Angular 21 + CSS Moderno Nativo (`@layer` / `oklch`) + Storybook | Tokens semânticos (*Dark Glass*), componentes acessíveis, animações táteis | Separa visual de lógica de negócio; tokens e componentes validados primeiro em `docs/design-mockups/` e reutilizados 1:1 no Angular 21 sem dependência de framework utilitário |
| **Frontend PWA** | Angular 21 (Zoneless + Standalone + Signals + `@angular/pwa`) | Live view, áudio 2-vias, PTZ + presets, sirene, settings, timeline de IA, Web Push no iPhone | Framework moderno sem `zone.js`, tipagem forte com TypeScript, contratos gerados do OpenAPI |
| **API de Negócio** | .NET 9 Minimal API (Cloud Run) | Auth pessoal (Google Sign-In/JWT), Firestore, Secret Manager, GCS signed URLs, Gemini Vision, Web Push, endpoint Alexa | Ecossistema maduro, alta performance, escala para zero no Cloud Run |
| **Bridge Nativo** | Python + `libTUTKGlobalAPIs.so` / `libIOTCAPIs.so` / `libAVAPIs.so` (VM ARM64) | Login VSaaS, sessão TUTK P2P, comandos `AVIOCTRL`, áudio bidirecional, envio de H.264/áudio ao `go2rtc` | As bibliotecas nativas da ThroughTek/TUTK (extraídas do APK) são ARM64 Android Bionic; veja `06-bibliotecas-proprietarias-tutk.md` |
| **Media Server** | `go2rtc` + Caddy (TLS) | Converte o fluxo único da câmera para **WebRTC**, **MSE (WebSocket)** e **RTSPS** (Alexa) | Evita múltiplas conexões simultâneas na câmera e entrega sub-second latency sem fallbacks legados |
| **IA em 2 Camadas** | YOLO/ONNX (na VM) + Gemini Flash (GCP) | Camada 1 filtra pessoa/pet grátis na VM; Camada 2 descreve a cena em português para a notificação | Combina velocidade/custo zero de borda com inteligência rica na nuvem |
| **Alexa Integration** | AWS Lambda (Smart Home Skill v3) | Responde `Alexa.Discovery` e `Alexa.CameraStreamController` apontando para o RTSPS da VM | Único caminho oficial para ver câmera customizada no Echo Show / Fire TV |

---

## 4. Fluxos Principais

### 4.1. Live View e Baixa Latência
1. O `tutk-bridge` mantém 1 sessão P2P ativa (`mode=0` direto graças ao IP público da VM, evitando o limite de `0.6 fps` do modo Relay) e empurra H.264 + áudio continuamente para o `go2rtc`.
2. O Angular PWA conecta ao `go2rtc` via **WebRTC** (prioritário) ou **MSE sobre WSS** (fallback instantâneo) com perseguição de borda ao vivo (`< 0.5s`).

### 4.2. Detecção de IA + Pré-Buffer + Notificação no iPhone
1. O `tutk-bridge` mantém um **ring-buffer circular de 5 segundos** em RAM com os pacotes H.264 mais recentes.
2. A cada 1 segundo (ou em keyframes), o **YOLO/ONNX** analisa o frame na VM.
3. Se detectar `person` ou `dog`/`cat` acima do limiar configurado (com cooldown de 45s):
   - Salva o **snapshot JPEG** e inicia a gravação de mais 10s, gerando um **MP4 de 15s** (5s antes + 10s depois).
   - Faz upload para o **GCS** e notifica `POST /internal/events` na **API .NET**.
4. A **API .NET** chama o **Gemini Flash** com o snapshot para gerar um resumo curto (ex.: *"Pessoa detectada perto da porta"*), grava o evento no **Firestore** e dispara **Web Push** para os iPhones inscritos.

### 4.3. Controles de Hardware (PTZ, Presets, Sirene, Settings)
- Angular → `POST /api/camera/ptz` (com JWT) → API .NET valida permissão → envia ao `tutk-bridge` → `avSendIOCtrl(0x1001, speed=8)` → câmera.
- Presets são salvos tanto no hardware (`0x440` / `0x1001`) quanto com nomes amigáveis no **Firestore** (ex.: Slot 1 = *"Porta de Entrada"*).


---

## 5. Evolução Argos v4 — Hub Multi-Câmeras, Modo Claro & Ports & Adapters

Na versão **v4 (Argos — *"Sua casa sob olhar atento."*)**, a arquitetura evoluiu para suportar múltiplas câmeras open-source, autenticação familiar real e mídia zero-lag com troca limpa entre modo local e nuvem:

- **Tema & Identidade:** Modo Claro padrão (`Semantic / Color · Light`, `#F3F4F6`, `Plus Jakarta Sans` + `Inter`, `App Icon · Argos`, zero cards aninhados nas telas `00/06/06B/07/07A/07B`), com Modo Escuro preservado em `[data-theme="dark"]`.
- **Roteamento Angular 21 Zoneless:** `/` (`00 · Chegada` com `guestOnlyGuard`), `/login` (`06`/`06B`), `/live` (`01`/`03`/`05`), `/cameras/add` (`07`/`07A`/`07B`), `/history` (`04`), `/history/:eventId` (`09 · Detalhe do Alerta de Pet`) e `/settings` (`08`), protegidos por `authGuard`.
- **Arquitetura Hexagonal (Ports & Adapters):**
  - `IFamilyAuthVerifier`: `LocalBearerAuthVerifier` (local/testes) ↔ `FirebaseJwtAuthVerifier` (JWT RS256 JWKS + allowlist Firestore + fail-closed em produção).
  - `IMediaAssetStore`: `LocalDiskMediaAssetStore` ↔ `GcsMediaAssetStore` (`events/{cameraId}/{eventId}.jpg`, lifecycle 30 dias em `infra/terraform/argos-v4-storage.tf`).
  - `IWebPushDispatcher`: `LoggingWebPushDispatcher` ↔ Web Push VAPID rico (`image` + deep-link `/history/{eventId}` tratado em `sw-push-handler.ts`).
  - `ICredentialProtector`: `AesGcmCredentialProtector` (AES-256-GCM com nonce único de 12 bytes) protegendo senhas/URIs das câmeras cadastradas.
- **Hub Open-Source + Plugin TUTK Opcional:** `camera_hub.py` provisiona streams dinamicamente via API REST do `go2rtc` (`tapo`, `intelbras`, `hikvision`, `dahua`, `reolink`, RTSP/ONVIF) e isola as `.so` proprietárias da Motorola atrás de `TUTK_PLUGIN_ENABLED=true|false`.
- **Pipeline de Mídia Zero-Lag:** `McVideoStageComponent` tenta **WebRTC** primeiro com fallback automático para **MSE** em `2.5s`; bootstrap desacoplado conecta o vídeo imediatamente via URL em cache; `media_pipeline.py` implementa demuxer de áudio TUTK (`0x8A`/`0x8B`/`0x8C`/`0x88`), `H264KeyframeGate` (SPS+PPS+IDR) e `BoundedFrameQueue`.

- **CI/CD Automatizado (GitHub Actions + OIDC):** workflows `.github/workflows/ci.yml` (gate de 73 testes + Playwright `1440×900` / `430×932`) e `.github/workflows/cd-production.yml` (deploy seletivo por camada via GCP Workload Identity Federation sem chaves JSON estáticas + smoke tests pós-deploy), documentados em `docs/17-cicd-github-actions-arquitetura.md`.

- **Ambiente Dev Isolado (`develop` → `main`):** `.github/workflows/cd-dev.yml` publica automaticamente na branch `develop` o serviço Cloud Run **`motocam-api-dev`** (`min=0`, `max=1`, `Staging`) e o **Firebase Hosting Preview Channel `dev`** (`$0/mês`), permitindo validar mudanças reais em nuvem antes do PR para `main`.


---

## 6. Arquitetura de Roteamento Ponta a Ponta (Argos v4)

O roteamento do Argos opera em **3 camadas coordenadas** (Browser/PWA, Cloud Run/API e Rede/Mídia na VM ARM64):

### 6.1 Roteamento no Frontend (Angular 21 SPA + Firebase Hosting Rewrite)
1. **Árvore de Rotas (`apps/web-angular/src/app/app.routes.ts`):**
   - `/` → `LandingPageComponent` (`00 · Chegada`) protegida por **`guestOnlyGuard`** (se o usuário já estiver autenticado, redireciona automaticamente para `/live`).
   - `/login` → `LoginPageComponent` (`06 · Login` / `06B · Acesso recusado`).
   - `/live`, `/cameras/add`, `/history`, `/history/:eventId`, `/settings` → protegidas por **`authGuard`** (usuário anônimo ou recusado é redirecionado para `/login` via `UrlTree`).
   - `**` → fallback redirecionando para `/`.
2. **Controle de Chrome (`routeChrome: 'public' | 'app'`):**
   - Rotas públicas/focadas (`/`, `/login`, `/cameras/add`, `/history/:eventId`) ocultam a barra de navegação inferior/lateral para preservar a estética limpa sem cards aninhados (`docs/16`).
   - Rotas principais (`/live`, `/history`, `/settings`) exibem a barra de navegação sincronizada bidirecionalmente com `Router.events` (`NavigationEnd`) — suportando botões Voltar/Avançar do navegador e deep-links sem reload.
3. **Rewrite no Firebase Hosting (`firebase.json`):**
   - A regra `{ "source": "**", "destination": "/index.html" }` garante que qualquer acesso direto a uma URL profunda (como `/history/evt_pet_42` aberto a partir de uma notificação Web Push no iPhone) entregue o `index.html` com `HTTP 200` em vez de `404`, permitindo ao Angular Router assumir o controle no cliente.

### 6.2 Roteamento de API & Tráfego entre Ambientes (Cloud Run + CORS + Endpoint Filter)
- **Separação de Ambientes em Runtime (`config.json`):** o mesmo bundle Angular serve Dev e Produção; apenas o arquivo efêmero `dist/web-angular/browser/config.json` (gerado no deploy a partir do Secret Manager) define `apiBaseUrl`:
  - **Dev (`https://motocam-studio-203--dev-j06m48po.web.app`):** roteia chamadas para `https://motocam-api-dev-g7nz2iwuaa-uc.a.run.app` (`ALLOWED_ORIGINS` restrito ao domínio do canal `dev`).
  - **Produção (`https://motocam-studio-203.web.app`):** roteia chamadas para `https://motocam-api-g7nz2iwuaa-uc.a.run.app`.
- **Roteamento de Revisões no Cloud Run:** cada deploy cria uma revisão imutável (ex.: `motocam-api-00007-6r7` em Prod, `motocam-api-dev-00003-k5q` em Dev). O Cloud Run só move 100% do tráfego após o container passar no healthcheck, permitindo rollback instantâneo (`update-traffic --to-revisions`) sem rebuild.
- **Roteamento Interno no `.NET 9` (`Program.cs`):**
  - `/health`: público (Uptime Check & Cloud Run probe).
  - `/internal/webhooks/ai-event`: protegido por `X-Bridge-Secret` (comparação em tempo constante).
  - `/api/v1/**`: passa por `EndpointFilter` centralizado que delega a `IFamilyAuthVerifier` (`401` sem token/inválido, `403` fora da família, `200` autorizado), com exceção explícita de `/api/v1/alexa/stream` (autenticado por `X-Alexa-Skill-Secret`). Em `Production`, `AUTH_DEV_BYPASS` é forçado como `false` (fail-closed).

### 6.3 Roteamento de Mídia & Rede (WebRTC → MSE + Caddy + IAP)
- **Player Adaptativo (`McVideoStageComponent`):** tenta **WebRTC (UDP)** via sinalização WS do `go2rtc` primeiro; se o ICE não fechar em `2500ms`, roteia automaticamente para **WSS/MSE (TCP 443)** sem intervenção do usuário.
- **Proxy Reverso Caddy na VM ARM64 (`104-155-164-177.nip.io`):** termina TLS 1.3 (Let's Encrypt) e roteia `/api/ws*` e `/api/webrtc*` para o `go2rtc` (`127.0.0.1:1984`) e `/api/*` para o bridge Python (`127.0.0.1:8000`).
- **Roteamento de Deploy Seguro:** GitHub Actions acessa a VM via `--tunnel-through-iap` (Identity-Aware Proxy), dispensando porta SSH 22 exposta na internet.
