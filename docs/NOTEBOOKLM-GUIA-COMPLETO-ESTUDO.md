# MotoCam Studio — Guia Mestre de Engenharia Multi-Cloud (Bundle NotebookLM v2)

> **Projeto:** MotoCam Studio — PWA Apple HIG (Angular 21 Zoneless, CLS = 0) + API .NET 9 (GCP Cloud Run) + Bridge TUTK ARM64 (GCP Compute Engine + go2rtc + Caddy + RTSPS TLS) + IA de Visão (AWS Rekognition SigV4 em us-east-2) + Alexa Smart Home Skill (AWS Lambda) + Apple HomeKit HKSV (Scrypted LAN) + Observabilidade Free Tier.
> **Hardware alvo:** Câmera IP Motorola MDY2500 (Firmware 2.0.7.9).
> **Cobertura deste bundle:** 15 capítulos técnicos completos (`00` a `14`) + `verify.md`.

---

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

# 01 — Architecture Decision Records (ADRs)

ADRs (*Architecture Decision Records*) registram **o porquê** de cada escolha técnica, quais alternativas foram consideradas e quais trade-offs aceitamos. Isso serve tanto como guia de estudo quanto como memória viva do projeto.

---

## ADR-001: Angular 21 (Zoneless + Standalone + Signals) + CSS Moderno Nativo + Storybook
- **Status:** Aprovado
- **Contexto:** Precisamos de um PWA responsivo e instalável no iPhone com estética *Dark Glass* (nível Apple Home / UniFi Protect) e componentes bem estruturados, aproveitando o ecossistema moderno do Angular CLI `21.0.3` já instalado localmente.
- **Decisão:** Usar **Angular 21** com detecção de mudanças **Zoneless** (sem `zone.js`), Standalone Components, Signals / `httpResource()`, `@angular/pwa`, **CSS Moderno Nativo** (`@layer`, `oklch`, Nesting, Container Queries) para tokens semânticos e **Storybook** para desenvolver e testar o Design System isoladamente.
- **Alternativas descartadas:** Frontend em Python/HTML estático (difícil escalar UX e tipagem); Angular Material pronto (visual genérico, difícil atingir a estética *Dark Glass* limpa); Angular com `zone.js` legado.
- **Consequências:** Bundle menor, performance superior em atualizações de telemetria/vídeo, tipagem ponta a ponta (via OpenAPI) e manutenibilidade.

## ADR-002: Backend Híbrido — .NET 9 (Cloud Run) + Python (VM ARM64)
- **Status:** Aprovado
- **Contexto:** As bibliotecas nativas da câmera (`libTUTKGlobalAPIs.so`, `libIOTCAPIs.so`, `libAVAPIs.so`) são binários **Android ARM64 Bionic** que exigem sessão UDP persistente e `ffmpeg`/`go2rtc`. Já a lógica de negócio (Auth, Firestore, Push, Gemini, Alexa) se beneficia de tipagem forte e execução serverless.
- **Decisão:** Separar responsabilidades:
  - **`.NET 9` no Cloud Run:** API pública, autenticação, Firestore, Secret Manager, GCS, Gemini Vision, Web Push e contrato da Alexa.
  - **`Python` na VM ARM64 (`t2a-standard-1`):** microserviço fino dedicado apenas ao TUTK/AVAPI, ring-buffer de vídeo, `go2rtc` e inferência local YOLO/ONNX.
- **Alternativas descartadas:** Tudo em Python (usuário prefere .NET para backend principal); tudo em .NET dentro do container Termux (instalar SDK .NET no ambiente Bionic ARM64 adiciona atrito desnecessário).
- **Consequências:** Arquitetura limpa com fronteira explícita via contrato HTTP/OpenAPI entre `.NET` e `Python`.

## ADR-003: Cloud Firestore como Banco de Dados Principal
- **Status:** Aprovado
- **Contexto:** O backend `.NET` roda no **Cloud Run** (stateless, escala para zero). Precisamos persistir histórico de eventos de IA, nomes de presets PTZ, preferências e assinaturas Web Push com o menor custo possível.
- **Decisão:** Usar **Cloud Firestore (Native Mode)**.
- **Alternativas descartadas:**
  - **Cloud SQL (PostgreSQL):** custa ~US$ 8–12/mês contínuos sem free tier permanente.
  - **SQLite:** não persiste em Cloud Run (disco efêmero).
- **Consequências:** **US$ 0/mês** dentro do free tier permanente (1 GiB, 50k leituras/dia, 20k escritas/dia). Modelagem orientada a documentos simples.

## ADR-004: IA em 2 Camadas (YOLO/ONNX na VM + Gemini Flash no GCP) + Clipe 15s (Pré-buffer 5s)
- **Status:** Aprovado
- **Contexto:** Detecção de movimento pura gera muitos falsos positivos, e enviar todos os frames para a nuvem geraria custo alto. Gravação 24/7 no GCS também seria cara e desnecessária para 1 câmera.
- **Decisão:**
  1. **Camada 1 (Borda):** `YOLOv8n` em formato **ONNX** rodando na CPU ARM64 da VM filtra apenas `person` / `pet` (custo US$ 0).
  2. **Camada 2 (Nuvem):** Somente em eventos validados, a API `.NET` envia o snapshot ao **Gemini Flash** (Vertex AI / Google AI) para gerar descrição natural em português na notificação.
  3. **Gravação:** Ring-buffer circular de 5s em RAM + 10s pós-evento = clipe MP4 de 15s salvo no **GCS** (com política de lifecycle para apagar após 30 dias).
- **Consequências:** Experiência de câmera premium com custo de IA e storage na casa de centavos por mês.

## ADR-005: HTTPS Gratuito sem Domínio Próprio (Firebase Hosting + Cloud Run + DuckDNS/Caddy)
- **Status:** Aprovado
- **Contexto:** PWA no iPhone (Web Push) e Alexa exigem HTTPS com certificado válido, e o usuário ainda não comprou um domínio próprio.
- **Decisão:** Usar os domínios HTTPS gratuitos nativos do **Firebase Hosting** (`*.web.app`) e **Cloud Run** (`*.run.app`), e **DuckDNS + Caddy** (Let's Encrypt automático) na VM ARM64 para o tráfego de mídia (`go2rtc`).
- **Consequências:** Zero custo de domínio no início; migrar para domínio próprio no futuro exige apenas apontar DNS e alterar 1 variável de ambiente.

## ADR-006: Autenticação Pessoal / Família + GCP Secret Manager
- **Status:** Aprovado
- **Contexto:** O app será de uso pessoal/familiar. Credenciais da conta Motorola (`hellosecurity-DIY`) e chaves VAPID/JWT nunca devem ficar no código ou no frontend.
- **Decisão:** Autenticação de usuários via **Firebase Auth (Google Sign-In)** com allowlist de e-mails da família validada na API `.NET`. Credenciais Motorola e chaves privadas ficam exclusivamente no **GCP Secret Manager**.
- **Consequências:** Login em 1 toque no iPhone, segurança forte e custo **US$ 0/mês**.

## ADR-007: Escopo Modern-Only (Sem Retrocompatibilidade com iOS/Browsers Antigos)
- **Status:** Aprovado
- **Contexto:** Manter suporte a iOS e navegadores antigos exigiria empacotar e manter fallback HLS (alta latência de 3–8s) e polyfills legados.
- **Decisão:** Focar exclusivamente em navegadores e iOS modernos (WebRTC nativo, `ManagedMediaSource` / MSE sobre WSS e Web Push nativo). Remover fallback HLS, `zone.js` e polyfills legados do escopo.
- **Consequências:** Menos código para manter, menor superfície de bugs e latência consistentemente sub-segundo (`< 0.5s`).

## ADR-008: CSS Moderno Nativo (Zero Tailwind) + Mockups HTML/CSS Interativos antes do Angular 21
- **Status:** Aprovado
- **Contexto:** Precisávamos escolher entre Tailwind CSS v4 vs. CSS Moderno Nativo para estilização e entre Figma vs. Mockups HTML/CSS para validar o Design System *Dark Glass*.
- **Decisão:** Adotar **CSS Moderno Nativo (Zero Tailwind)** organizado em Cascade Layers (`@layer tokens, base, components, utilities;`), cores perceptuais `oklch()` com derivações `color-mix(in oklab, ...)`, CSS Nesting nativo, Container Queries (`@container`), animações de Top Layer (`<dialog>`, `[popover]`, `@starting-style`, `transition-behavior: allow-discrete`) e validar toda a experiência primeiro em um **Kit de Mockups HTML/CSS Interativos** (`docs/design-mockups/`) cujos arquivos `tokens.css` e `components.css` migram 1:1 para o Angular 21 + Storybook.
- **Alternativas descartadas:** Tailwind CSS v4 (dependência extra de build, templates Angular poluídos com dezenas de classes utilitárias e abstração desnecessária para um Design System autoral em navegadores modernos); Figma primeiro (não permite testar de verdade micro-interações físicas como `clip-path` de 700ms nos presets, *drag-to-dismiss* com velocidade, foco nativo do `<dialog>` nem stream real do `go2rtc`).
- **Consequências:** Zero dependências de CSS, templates Angular limpos e semânticos, fidelidade de 100% entre protótipo e código final, e excelente material de estudo da plataforma Web moderna.

---

# 02 — Especificação do Design System ("Dark Glass")

Este documento define a linguagem visual, os tokens semânticos, as regras de animação e o catálogo de componentes do **MotoCam Studio** antes de escrevermos código.

---

## 1. Direção Estética: *Dark Glass* (Apple Home + UniFi Protect)
Câmeras de segurança são usadas frequentemente à noite e em telas de celular. Uma interface escura com profundidade sutil mantém o **vídeo como protagonista** e reduz fadiga visual.

Princípios (alinhados com *Design Engineering*):
1. **O vídeo é o herói:** controles flutuam em superfícies translúcidas (`backdrop-filter: blur(16px)`), nunca competindo com a imagem da câmera.
2. **Feedback tátil imediato:** botões respondem ao toque com `transform: scale(0.97)` em `120ms`.
3. **Movimento com propósito:** nunca usar `transition: all`; usar curvas customizadas fortes (`--ease-out` para entradas/respostas, `--ease-drawer` para gavetas mobile).
4. **Números tabulares (`font-variant-numeric: tabular-nums`):** relógios, FPS, armazenamento e timestamps nunca "tremem" horizontalmente ao atualizar.

---

## 2. Arquitetura CSS Moderno Nativo (`@layer` + Tokens Semânticos `oklch`)

Toda a folha de estilos segue uma ordem explícita de **Cascade Layers** — sem pré-processadores e sem dependências utilitárias:

```css
@layer tokens, base, components, utilities;
```

- **Cores perceptuais (`oklch`) e mistura segura (`color-mix(in oklab, ...)`):** definimos tokens base em `oklch()` para luminosidade uniforme e derivamos variações/transparências exclusivamente com `color-mix(in oklab, ...)` (evitando `in oklch` com neutros, que pode gerar matiz avermelhado no Chromium).
- **Overlays nativos na Top Layer:** `mc-bottom-sheet` usa `<dialog closedby="any">` aberto com `.showModal()` + contenção de scroll (`overscroll-behavior: contain`) + `@starting-style` e `transition-behavior: allow-discrete`; `mc-toast` usa `[popover="manual"]`.

### Cores e Superfícies (WCAG AA Verificado)
| Token | Valor (`oklch`) | Uso & Contraste |
| --- | --- | --- |
| `--surface-canvas` | `oklch(13% 0.018 255)` | Fundo principal do app (`~#070A10`) |
| `--surface-card` | `oklch(20% 0.024 255 / 0.76)` | Cards com efeito vidro (`blur(18px)`) |
| `--surface-elevated` | `oklch(25% 0.028 255 / 0.88)` | Modais, bottom sheets, botões ativos |
| `--border-subtle` | `oklch(100% 0 0 / 0.10)` | Contorno fino de 1px nos cards |
| `--border-strong` | `oklch(100% 0 0 / 0.20)` | Hover / divisores |
| `--border-ui` | `oklch(100% 0 0 / 0.28)` | Contorno de controles/switches (contraste ≥ 3:1) |
| `--text-primary` | `oklch(98% 0.005 255)` | Títulos e dados principais (contraste > 16:1) |
| `--text-secondary` | `oklch(79% 0.018 255)` | Labels, metadados e subtítulos (contraste > 8:1) |
| `--text-muted` | `oklch(69% 0.02 255)` | Textos auxiliares (contraste > 5.2:1) |
| `--accent-primary` | `oklch(54% 0.20 256)` | Ações primárias (contraste ≥ 4.7:1 com texto branco) |
| `--status-live` | `oklch(68% 0.17 160)` | Câmera online / transmissão ativa (`--status-live-text` > 8:1) |
| `--status-warning` | `oklch(75% 0.16 75)` | Reconectando / modo Relay / alerta moderado |
| `--status-danger` | `oklch(53% 0.21 27)` | Sirene ativa / câmera offline (contraste ≥ 4.6:1 com texto branco) |

### Curvas de Movimento & Durações
```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);

--dur-press: 120ms;   /* feedback de clique/toque */
--dur-ui: 180ms;      /* hover, badges, popovers */
--dur-sheet: 280ms;   /* bottom sheet e modais */
```
*(Respeitando `@media (prefers-reduced-motion: reduce)` automaticamente.)*

### Tipografia e Espaçamento
- **Fonte UI:** `Inter` / `-apple-system` (SF Pro no iPhone).
- **Escala:** `12px` (micro/telemetry), `14px` (body/controls), `16px` (card title), `20px` (screen header).
- **Alvos de toque mobile (WCAG / Apple HIG):** mínimo **`44px × 44px`** em todos os botões de PTZ, presets, microfone e ações rápidas.

---

## 3. Estados Visuais da Câmera
Todo componente de vídeo e status deve cobrir explicitamente os 6 estados reais:
1. **`connecting`** — shimmer sutil + badge âmbar *"Conectando..."*.
2. **`live`** — vídeo limpo + ponto pulsante verde *"AO VIVO"* + telemetria opcional (resolução/FPS/modo P2P).
3. **`reconnecting`** — último frame congelado com overlay translúcido + spinner discreto.
4. **`offline`** — estado vazio claro com botão *"Reconectar"*.
5. **`siren_active`** — borda vermelha pulsante sutil ao redor do player + botão destacado *"Desligar Sirene"*.
6. **`talking`** — indicador de microfone ativo com onda de áudio enquanto o usuário segura *"Falar"*.

---

## 4. Catálogo de Componentes (`libs/design-system` + Storybook)

| Componente | Selector Angular | Stories obrigatórias no Storybook |
| --- | --- | --- |
| **Glass Card** | `mc-glass-card` | Default, Elevated, Interactive, Danger border |
| **Button** | `mc-button` | Primary, Secondary, Ghost, Danger, Loading, Disabled, Icon-only (44px) |
| **Status Pill** | `mc-status-pill` | Live, Reconnecting, Offline, Siren, Relay Warning |
| **Video Stage** | `mc-video-stage` | Connecting, Live (16:9), Reconnecting, Offline, Fullscreen overlay |
| **PTZ Pad** | `mc-ptz-pad` | Idle, Pressing direction (visual feedback), Disabled (offline) |
| **Preset Bar** | `mc-preset-bar` | 4 slots com label customizado + progresso visual no long-press (700ms) para salvar |
| **Hold-to-Talk Button** | `mc-talk-button` | Idle, Recording/Transmitting, Mic permission denied |
| **Event Card** | `mc-event-card` | Person alert (com descrição Gemini), Pet alert, Loading skeleton |
| **Bottom Sheet** | `mc-bottom-sheet` | Settings drawer mobile (curva `--ease-drawer`, drag-to-close) |
| **Toast** | `mc-toast` | Info, Success, Error (entrada/saída espacial consistente) |

---

## 5. Layout Responsivo
- **iPhone (Portrait / PWA Standalone):**
  - Header compacto com nome da câmera + `mc-status-pill` + sino de notificações.
  - `mc-video-stage` fixo no topo (respeitando `env(safe-area-inset-top)`).
  - Barra de ações rápidas logo abaixo: **Falar (segurar)**, **Gravar 15s**, **Sirene**, **Ajustes** (abre `mc-bottom-sheet`).
  - Tabs inferiores limpas: **Controles (PTZ + Presets)** | **Eventos IA (Timeline)**.
- **Desktop / iPad (Landscape):**
  - Grid 2 colunas: Vídeo em destaque (68% largura) à esquerda + painel lateral fixo (32%) com PTZ, Presets e Timeline de Eventos à direita.

---

## 6. Protótipo Interativo de Referência
Antes de gerar o workspace Angular 21 + Storybook, todos os tokens e os 10 componentes acima são validados em código HTML/CSS real:
- **Kit Interativo:** `docs/design-mockups/index.html` (`tokens.css`, `components.css`, `mockups.js`), com alternância entre **App MotoCam (Desktop / Simulador iPhone 390×844)**, **Catálogo do Design System**, simulador dos **6 estados da câmera** e opção de conectar ao stream local `go2rtc` (`:1984`).
- **Guia de Estudo Completo:** `docs/07-design-system-css-moderno.md`.

---

# 03 — Contratos de API (OpenAPI 3.1 + Geração de Tipos)

No modelo de **Harness Engineering**, o contrato de API é a **fonte única da verdade**:
- A API **.NET 9** publica seu schema **OpenAPI 3.1** (`/openapi/v1.json`).
- O frontend **Angular** gera automaticamente seus tipos TypeScript (`openapi-typescript`) a partir desse schema — se um campo mudar no `.NET`, o build do Angular falha imediatamente em tempo de compilação.

---

## 1. API Pública: Angular PWA ↔ API .NET 9 (Cloud Run)
*Autenticação:* `Authorization: Bearer <Firebase ID Token / JWT>` (validado contra a allowlist de e-mails da família).

### 1.1. Câmera & Status
- **`GET /api/v1/camera/status`**
  ```json
  {
    "nickname": "Câmera apto 203",
    "connected": true,
    "sessionMode": "P2P",
    "model": "MDY2500",
    "firmware": "2.0.7.9",
    "storageTotalMb": 252,
    "storageFreeMb": 55,
    "fps": 15.2,
    "resolution": { "width": 1920, "height": 1080 },
    "settings": {
      "quality": 1,
      "videoMode": 0,
      "motionSensitivity": 50,
      "nightMode": "auto"
    },
    "streams": {
      "webrtcUrl": "https://motocam-edu.duckdns.org/api/webrtc?src=mdy2500",
      "mseWsUrl": "wss://motocam-edu.duckdns.org/api/ws?src=mdy2500"
    }
  }
  ```

### 1.2. Controles de Hardware
- **`POST /api/v1/camera/ptz`**
  ```json
  { "action": "left", "speed": 8, "point": 0 }
  ```
  *`action` enum:* `stop | up | down | left | right | left_up | left_down | right_up | right_down | auto | set_preset | goto_preset | clear_preset`
- **`GET /api/v1/camera/presets`** & **`PUT /api/v1/camera/presets/{slot}`**
  ```json
  { "slot": 1, "label": "Porta de Entrada", "updatedAt": "2026-12-23T17:00:00Z" }
  ```
- **`POST /api/v1/camera/cruise`** → `{ "start": true, "horizontal": true }`
- **`POST /api/v1/camera/siren`** → `{ "enable": true }`
- **`PATCH /api/v1/camera/settings`**
  ```json
  { "quality": 1, "videoMode": 0, "motionSensitivity": 50, "nightMode": "auto" }
  ```

### 1.3. Eventos de IA & Clipes (Firestore + GCS)
- **`GET /api/v1/events?limit=30&label=person`**
  ```json
  {
    "items": [
      {
        "id": "evt_20261223_170512",
        "createdAt": "2026-12-23T17:05:12Z",
        "labels": ["person"],
        "confidence": 0.91,
        "aiSummary": "Uma pessoa passou pela sala carregando uma mochila.",
        "snapshotUrl": "https://storage.googleapis.com/...signed...",
        "clipUrl": "https://storage.googleapis.com/...signed...",
        "durationSec": 15
      }
    ]
  }
  ```
- **`POST /api/v1/recordings/clip`** → `{ "durationSec": 15 }` (dispara gravação manual com pré-buffer de 5s)

### 1.4. Web Push (iPhone PWA)
- **`GET /api/v1/push/vapid-public-key`** → `{ "publicKey": "BEl6..." }`
- **`POST /api/v1/push/subscriptions`** → salva `{ endpoint, keys: { p256dh, auth } }` no Firestore
- **`POST /api/v1/push/test`** → envia notificação de teste

---

## 2. API Interna: API .NET 9 ↔ Python TUTK Bridge (VM ARM64)
*Autenticação:* Header `X-Bridge-Secret: <segredo do GCP Secret Manager>` sobre HTTPS (Caddy).

- `GET /internal/status` — lê `DEVINFO`, settings e modo TUTK (`P2P` / `LAN` / `Relay`) + FPS atual.
- `POST /internal/ptz` — envia `IOTYPE_USER_IPCAM_PTZ_COMMAND` (`0x1001`).
- `POST /internal/siren` — envia `IOTYPE_VTECH_SET_SIREN_REQ` (`0x745`).
- `POST /internal/settings` — envia `0x320` (quality), `0x370` (flip/mirror), `0x324` (motion), `0x715` (night mode).
- `POST /internal/clip` — exporta ring-buffer 5s + 10s para GCS e retorna `gcsObjectPath`.
- **Webhook (Bridge → API .NET):**
  - `POST /internal/webhooks/ai-event`
  ```json
  {
    "eventId": "evt_20261223_170512",
    "detectedAt": "2026-12-23T17:05:12Z",
    "labels": ["person"],
    "confidence": 0.91,
    "snapshotGcsPath": "events/2026-12-23/evt_20261223_170512.jpg",
    "clipGcsPath": "events/2026-12-23/evt_20261223_170512.mp4"
  }
  ```

---

## 3. Contrato Alexa: AWS Lambda ↔ API .NET 9
- **`GET /api/v1/alexa/stream`** (autenticado via `X-Alexa-Skill-Secret`)
  ```json
  {
    "endpointId": "G2FR...",
    "friendlyName": "Câmera Sala",
    "rtspUri": "rtsps://motocam-edu.duckdns.org:8322/mdy2500"
  }
  ```


---

## 4. Mapa Consolidado de Protocolos por Fronteira

| Fronteira / Endpoints | Protocolo de Rede & Transporte | Formato dos Dados | Autenticação / Segurança |
| --- | --- | --- | --- |
| **1. Angular 21 PWA ↔ API `.NET 9`** (`/api/v1/camera/*`, `/api/v1/events`, `/api/v1/push/*`) | **HTTPS** (HTTP/2 ou HTTP/3 sobre TCP/QUIC + TLS 1.3) | **REST + JSON** (contrato **OpenAPI 3.1**) | **Bearer JWT** (Firebase Auth / Google Sign-In) |
| **2. API `.NET 9` → iPhone (Alertas)** (Notificações no PWA instalado) | **Web Push (RFC 8030)** sobre HTTPS via Apple APNs | **JSON criptografado** (`aes128gcm`, RFC 8291) | **VAPID** (JWT assinado com ECDSA P-256, RFC 8292) |
| **3a. Vídeo/Áudio Primário (`webrtcUrl`)** (`/api/webrtc?src=mdy2500` no `go2rtc`) | Sinalização: **HTTPS POST**; Mídia: **WebRTC** (**ICE/STUN + DTLS + SRTP** sobre **UDP `8555`**) | Sinalização: texto **SDP**; Mídia: pacotes RTP com **H.264** + áudio **Opus/PCMA** | Criptografia ponta a ponta obrigatória do WebRTC (**DTLS-SRTP**) + TLS no Caddy |
| **3b. Vídeo Fallback (`mseWsUrl`)** (`wss://.../api/ws?src=mdy2500` no `go2rtc`) | **WSS** (WebSocket sobre TCP + TLS 1.3 na porta `443`) | Handshake inicial em **JSON** + frames binários **fMP4** (*Fragmented MP4*) para a API **MSE** do browser | **TLS 1.3** (Let's Encrypt via Caddy) |
| **4. Alexa (`Echo Show / Fire TV`)** (`Lambda` ↔ `/api/v1/alexa/stream` + `rtsps://...:8322`) | Controle: **HTTPS**; Mídia: **RTSPS** (RTSP 1.0 + RTP interleaved sobre **TCP/TLS `8322`**) | Controle: **Alexa JSON Directives v3**; Mídia: **RTP** (vídeo **H.264** + áudio **AAC**) | Header `X-Alexa-Skill-Secret` + certificado TLS válido exigido pela Amazon |
| **5. API `.NET 9` ↔ `Python TUTK Bridge`** (`/internal/*` e `/internal/webhooks/ai-event`) | **HTTPS** (via proxy reverso Caddy na VM) | **REST + JSON** | Header secreto `X-Bridge-Secret` (guardado no GCP Secret Manager) |
| **6. Serviços Internos do GCP** (`.NET 9` / `Bridge` ↔ Firestore, Secrets, GCS, Gemini) | **gRPC sobre HTTP/2 + TLS** (Firestore e Secret Manager); **HTTPS REST** (GCS e Vertex AI/Gemini) | **Protobuf** (gRPC) e **JSON / Signed URLs** (GCS/Gemini) | **IAM Service Account** nativa do Google Cloud (sem senhas fixas) |
| **7. `Python Bridge` → `go2rtc` (local na VM)** (`rtsp://127.0.0.1:8554/mdy2500`) | **RTSP sobre TCP** em loopback (`127.0.0.1`) | **RTP** carregando NAL units **H.264 Annex-B** | Isolado na rede interna de loopback da própria VM |
| **8. `Python Bridge` ↔ Nuvem Motorola/VSaaS** (`vsaas.mdx-...` e `vsaas-gateway.kalayservice.com`) | **HTTPS** (HTTP/1.1 e HTTP/2) | **JSON** + **OAuth 2.0** (*Authorization Code* + cookies de sessão) | Login da conta `hellosecurity-DIY` → `Bearer access_token` |
| **9. `Python Bridge` ↔ Câmera `MDY2500`** (via `libIOTCAPIs.so` + `libAVAPIs.so`) | **TUTK IOTC + AVAPI sobre UDP** (P2P direto via *UDP Hole Punching* ou Relay) | **Binário proprietário *little-endian***: structs C (`SMsgAVIoctrl*`), header `SFrameInfo` (24B) + **H.264 Annex-B** bruto e áudio (`0x8A`) | *License Key* OEM (`AQAAA...`) + login da câmera (`admin` + senha) + retransmissão confiável (`bResend=1`) |

### Por que dois protocolos de vídeo no Angular 21 (**WebRTC** e **WSS/MSE**)?
- **WebRTC (UDP):** entrega **latência abaixo de 300 ms** *e* **canal de microfone bidirecional** nativo no navegador (para falar pelo celular e sair no alto-falante da câmera).
- **WSS + MSE (TCP):** caso uma rede Wi-Fi corporativa ou operadora bloqueie portas UDP altas (`8555`), o player faz fallback automático em ~1 segundo para **WebSocket Secure (`wss://` na porta `443`)**, empurrando fragmentos **fMP4** direto no decodificador de hardware do navegador — sem precisar do antigo HLS.

---

# 04 — Harness Engineering no MotoCam Studio

Este documento explica **o que é Harness Engineering** e define os guardrails, contratos e verificações que governam o desenvolvimento do **MotoCam Studio**.

---

## 1. O que é Harness Engineering?
Em engenharia de software assistida por IA (e em times modernos), **Harness Engineering** significa investir primeiro no **ambiente de verificação e controle ("harness")** que envolve o código, em vez de sair codando às cegas:

1. **Contratos explícitos:** fronteiras entre serviços definidas antes da implementação (OpenAPI, tokens de Design System, schemas de evento).
2. **Invariantes mecânicas:** regras que a própria máquina verifica (compilador, linter, gerador de tipos, alertas de custo), em vez de depender da memória humana.
3. **Feedback loops rápidos e isolados:** poder testar o Design System (Storybook), a API `.NET` (testes de contrato) e o fluxo de mídia de forma independente.
4. **Decisões rastreáveis:** todo trade-off relevante vira um ADR em `docs/01-adrs.md`.

---

## 2. Invariantes do Projeto (Regras Inegociáveis)

| Área | Invariante | Como é verificada |
| --- | --- | --- |
| **Segurança** | Zero senhas, tokens VSaaS, chaves VAPID ou JSON de Service Account no Git | `.gitignore` + pre-commit/grep check + GCP Secret Manager |
| **Contratos API** | Frontend Angular nunca "chuta" nomes de campos da API `.NET` | OpenAPI 3.1 exportado pelo `.NET` → `openapi-typescript` gera tipos no Angular |
| **Design System** | Zero frameworks utilitários externos, `@layer` obrigatório, zero `transition: all`, zero `scale(0)` / `ease-in`, `color-mix(in oklab, ...)` (nunca `in oklch` com neutros), Lighthouse Accessibility = `100`, alvos de toque ≥ `44px` | Auditoria estática + validação em `docs/design-mockups/` e Storybook via Chrome DevTools MCP |
| **Latência de Vídeo** | Player deve manter atraso `< 1.0s` da borda ao vivo e `readyState === 4` sem spinner infinito | Verificação automatizada no Chrome DevTools (`currentTime` e `buffered`) |
| **Resiliência TUTK** | Queda de rede ou timeout na câmera nunca derruba a API; reconexão automática com backoff | Loop de reconexão isolado no `tutk-bridge` + healthcheck HTTP |
| **Orçamento GCP** | Nunca estourar os US$ 300 de trial por surpresa | GCP Budget Alerts em **25% (US$ 75)**, **50% (US$ 150)** e **80% (US$ 240)** + lifecycle de 30 dias no GCS + cooldown de 45s na chamada Gemini Vision |
| **Escopo Modern-Only** | Zero `zone.js`, polyfills legados ou fallback HLS; foco exclusivo em Angular 21 Zoneless + WebRTC/MSE | Check em `angular.json`/`package.json` + contrato OpenAPI contendo apenas `webrtcUrl` e `mseWsUrl` |

---

## 3. Pipeline de Verificação (`make verify`)
Antes de concluir qualquer fase ou PR, o harness executa um único comando de verificação local:

1. **Design System & Angular:**
   - `npm run lint` (ESLint + regras de acessibilidade de template Angular)
   - `npm run build` (TypeScript strict mode)
   - `npm run build-storybook` (garante que todas as stories compilam sem erro)
2. **Backend .NET 9:**
   - `dotnet build --warnaserror`
   - `dotnet test` (testes unitários + testes de contrato OpenAPI + mock do Firestore/Bridge)
   - Exportação do `openapi.json` e verificação de drift com os tipos TypeScript do Angular (`git diff --exit-code`).
3. **Python TUTK Bridge:**
   - `ruff check` + `pytest` (testes do ring-buffer, parser VSaaS e formato binário dos structs `AVIOCTRL`).
4. **Infraestrutura (Terraform):**
   - `terraform fmt -check` + `terraform validate`.

---

## 4. Definição de "Pronto" por Fase (Definition of Done)
Nenhuma fase avança para a próxima sem cumprir os 3 critérios:
1. **Evidência executada:** build/testes passando e validação visual real (no Storybook / Chrome DevTools ou teste ao vivo na câmera).
2. **ADR atualizado:** se alguma decisão técnica mudou durante a fase, registrar em `docs/01-adrs.md`.
3. **Guia de Estudo publicado:** documento correspondente em `docs/study-guides/` escrito para estudo posterior.

---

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

---

# 06 — Bibliotecas Proprietárias ThroughTek (TUTK) e Isolamento ARM64

Este documento explica em detalhes **o que são** as bibliotecas `.so` extraídas do aplicativo `hellosecurity-DIY`, **quem realmente as fabrica**, **por que somos obrigados a usá-las** e como as isolamos arquiteturalmente do restante do projeto.

---

## 1. De Onde Vêm Essas Bibliotecas? (Motorola vs. VTech vs. ThroughTek)
Apesar de o produto ser vendido com a marca **Motorola (`MDY2500`)** e o app se chamar `hellosecurity-DIY`, a engenharia reversa revelou uma cadeia OEM clássica de IoT:
1. **Motorola / MDX:** licenciamento da marca e portal de contas (`vsaas.mdx-motorolasecurity.com`).
2. **VTech:** fabricante OEM do hardware/firmware (como provado na resposta real `DEVINFO`: `model='MDY2500'`, `vendor='vtech'`, `version=2.0.7.9`).
3. **ThroughTek (TUTK — plataforma Kalay):** empresa taiwanesa fornecedora do **SDK P2P** embarcado tanto no firmware da câmera quanto no aplicativo mobile (usada também por marcas como Wyze, VTech e Bambu Lab).

Ou seja, **as bibliotecas não foram feitas do zero pela Motorola** — elas são o SDK oficial compilado da **ThroughTek (Kalay / IOTC)**.

---

## 2. O Que é Cada Arquivo `.so` Extraído do APK (`lib/arm64-v8a/`)?
Arquivos `.so` (*Shared Objects*) são bibliotecas nativas compiladas em C/C++ para Linux/Android — o equivalente exato às `.dll` no Windows ou `.dylib` no macOS.

Do APK `hellosecurity-diy-1-0-0-7.apk`, precisamos de **apenas 3 arquivos**:

| Arquivo | Tamanho | Função Exata |
| --- | --- | --- |
| **`libTUTKGlobalAPIs.so`** | ~3,2 MB | **Núcleo do SDK e Licenciamento:** valida a *License Key* oficial da VTech/Motorola (`TUTK_SDK_Set_License_Key`, que descriptografamos via AES-GCM de `InitCamActivity`), gerencia criptografia base e regiões dos servidores globais da Kalay. |
| **`libIOTCAPIs.so`** | ~264 KB (`v3.4.4.0` / `0x3040400`) | **Camada de Rede P2P (`IOTC` = *Internet of Things Cloud*):** faz o **UDP Hole Punching (NAT Traversal)**. Como a câmera está atrás do roteador Wi-Fi da sua casa sem portas abertas, tanto a câmera quanto nosso servidor contatam os *Master Servers* da ThroughTek usando o **UID de 20 caracteres** (`G2FR...`), trocam seus IPs/portas UDP públicas e abrem um túnel UDP direto (`mode=0` P2P direto, `mode=2` LAN direta ou `mode=1` Relay quando o NAT bloqueia). |
| **`libAVAPIs.so`** | ~247 KB | **Camada de Áudio, Vídeo e Controle (`AVAPI`):** roda *dentro* do túnel aberto pelo `IOTC`. Faz login na câmera (`avClientStart2` com `admin` + senha obtida na API VSaaS), envia/recebe comandos binários (`avSendIOCtrl`/`avRecvIOCtrl` — PTZ `0x1001`, Sirene `0x745`, Qualidade `0x320`, `DEVINFO` `0x330`), remonta quadros H.264 com retransmissão de pacotes perdidos (`avRecvFrameData2` com `bResend=1`) e trafega áudio nos dois sentidos (`avRecvAudioData` / `avSendAudioData`). |

> **O que descartamos do APK:** o aplicativo original traz outras bibliotecas pesadas (`libtutk_ffmpeg.so`, `libMediaConvert.so`, `libLocalRecorder.so`, `libRDTAPIs.so`, `libP2PTunnelAPIs.so`). Nós **não** usamos nenhuma delas — substituímos por `ffmpeg` moderno e `go2rtc`.

---

## 3. Por Que Somos Obrigados a Usá-las?
Existem 3 motivos técnicos objetivos (todos comprovados nos nossos testes ao vivo):

1. **Zero portas abertas na câmera:**
   O scan de 47 portas TCP diretamente no IP local da câmera (`192.168.31.131`) retornou **0 portas abertas** — o firmware `2.0.7.9` **não possui** servidor RTSP (`554`), ONVIF (`8899`) nem HTTP (`80`/`8080`). A única interface de comunicação da câmera é o cliente/daemon proprietário da ThroughTek.
2. **Protocolo fechado, criptografado e atrelado à License Key:**
   O protocolo UDP da Kalay não é público. Os pacotes são ofuscados/criptografados e exigem handshake assinado com a *License Key* da fabricante (`AQAAA...`). Quando testamos a biblioteca genérica do `wyze-bridge` (outra versão/licença do mesmo SDK), a conexão deu timeout; já com as 3 `.so` originais + a *License Key* descriptografada do APK, a câmera respondeu imediatamente.
3. **Única alternativa seria modificar o hardware fisicamente:**
   Para eliminar o protocolo TUTK completamente, seria preciso abrir a carcaça da câmera, soldar fios na porta serial UART/memória Flash SPI e instalar um firmware customizado — o que traz risco alto de inutilizar ("brickar") o aparelho e perder os drivers proprietários dos motores PTZ e da sirene.

---

## 4. Por Que Exigem VM ARM64 + Container Android Bionic (`termux-docker`)?
- As 3 bibliotecas foram compiladas para processadores **ARM 64-bit (`arm64-v8a`)** e linkadas contra a biblioteca C padrão do Android (**Bionic `libc.so`**), cuja interface binária (ABI) é incompatível com a `glibc` de distribuições Linux comuns (Ubuntu/Debian).
- Ao rodar o microserviço Python dentro da imagem `termux/termux-docker:aarch64` em um host **ARM64** (VM `t2a-standard-1` no Google Cloud ou seu Mac Apple Silicon), o sistema fornece o ambiente **Android Bionic nativo** que as `.so` esperam — com **100% de velocidade nativa**, sem nenhuma emulação QEMU.

---

## 5. Padrão de Arquitetura: *Anti-Corruption Layer (ACL)*
Para impedir que código binário proprietário "contamine" o restante da nossa aplicação, aplicamos o padrão **Anti-Corruption Layer (ACL)** (Adaptador selado):

```mermaid
flowchart LR
    subgraph Sealed["Fronteira Selada (1 container ARM64)"]
        SO["libTUTKGlobalAPIs.so\nlibIOTCAPIs.so\nlibAVAPIs.so"]
        Py["Python TUTK Bridge\n(Adapter)"]
        Go2RTC["go2rtc"]
        SO <--> Py
        Py -->|H.264 + Áudio padrão| Go2RTC
    end

    subgraph Clean["Arquitetura 100% Moderna e Padronizada"]
        DotNet["API .NET 9\n(OpenAPI 3.1 / REST)"]
        Ang["Angular 21 PWA\n(Zoneless + WebRTC / MSE)"]
        Alexa["Alexa Skill\n(RTSPS)"]
    end

    Py <-->|HTTPS JSON interno| DotNet
    DotNet <-->|REST / OpenAPI| Ang
    Go2RTC -->|WebRTC / MSE WSS| Ang
    Go2RTC -->|RTSPS| Alexa
```

**Resultado:** toda a complexidade proprietária fica trancada em um único container mínimo. Do lado de fora dele, **.NET 9**, **Angular 21** e **Alexa** falam exclusivamente protocolos abertos e modernos (**REST/OpenAPI, WebRTC, MSE e RTSPS**).

---

# 07 — Design System com CSS Moderno Nativo e Design Engineering

Guia de estudo do kit `docs/design-mockups/` (`tokens.css`, `components.css`, `mockups.js`, `index.html`). Para ver: `python3 -m http.server 8090 --directory docs/design-mockups` e abra `http://127.0.0.1:8090/`.

## 1. Por que CSS nativo (zero Tailwind)?
- Os navegadores-alvo são só modernos (ADR-007), então `@layer`, `oklch()`, nesting, container queries, `<dialog>` e Popover são Baseline.
- Templates Angular ficam semânticos (`<mc-button variant="primary">`), sem dezenas de classes utilitárias.
- `tokens.css` + `components.css` migram 1:1 para `libs/design-system` (ADR-008).

## 2. Cascade Layers
```css
@layer tokens, base, components, utilities;
```
A ordem das camadas decide quem vence, **não** a especificidade. Dentro delas usamos `:where()` para zerar especificidade (ex.: reset de `box-sizing` e anel de foco). Nunca usamos `*` como reset global.

## 3. Cores: `oklch()` e `color-mix()`
- `oklch(L% C H)`: luminosidade perceptual uniforme → fácil calcular contraste.
- Derivações: `color-mix(in oklab, var(--c), transparent 80%)`. **Nunca `in oklch` com neutros/transparente**: no Chromium, croma baixo vira matiz 0° (tom avermelhado).
- Contraste WCAG AA: texto ≥ 4.5:1, bordas de controles ≥ 3:1. Por isso `#3B82F6` com texto branco (3.68:1) foi trocado por `oklch(54% 0.20 256)` (≥ 4.7:1).
- Estado nunca só por cor: pílulas usam formas diferentes (círculo, losango, quadrado, triângulo).

## 4. Top Layer nativa
- **`<dialog>` + `showModal()`**: foco preso, `Esc`, inert, `::backdrop` e retorno de foco de graça. Não usar `role="dialog"`/`aria-modal`.
- `closedby="any"` = clique fora fecha (Chrome/Firefox); Safari recebe fallback em JS.
- `overscroll-behavior: contain` no dialog e no `::backdrop` (com `overflow: hidden`) impede rolar a página atrás.
- Entrada/saída animadas: `@starting-style` + `transition-property: opacity, transform, display, overlay` + `transition-behavior: allow-discrete`. Nunca `display:flex` no `dialog` base — só em `dialog[open]`.
- Toasts: `popover="manual"` (sem `z-index`).

## 5. Layout responsivo
`container-type: inline-size` no app: o **componente** decide (≥ 920px = 2 colunas; abaixo = abas), por isso o "Simulador iPhone" se comporta igual a um celular real. `100dvh` evita o bug da barra do Safari.

## 6. Design Engineering (Emil Kowalski) aplicado

| Antes | Depois | Por quê |
| --- | --- | --- |
| `transition: all` | propriedades listadas | evita animar o que não deve |
| sem `:active` | `scale(0.97)` em 120ms | o botão "ouve" o toque |
| `scale(0)` na entrada | `scale(.96)` + opacidade | nada surge do nada |
| `ease-in` | `--ease-out` / `--ease-drawer` | resposta imediata |
| hover sempre ativo | `@media (hover:hover) and (pointer:fine)` | toque não dispara hover |
| keyframes em toasts | transitions + `@starting-style` | interrompíveis |
| salvar preset com clique | segurar 700ms com `clip-path` linear; soltar em 180ms | lento onde o usuário decide, rápido onde o sistema responde |
| fechar sheet por limiar fixo | distância ≥ 110px **ou** velocidade > 0,11 | um "flick" basta; arrasto para cima com atrito (×0,18) |

Movimento: tudo que é espacial fica em `prefers-reduced-motion: no-preference`; com `reduce` sobra só fade curto.

## 7. Verificação feita (harness)
Lighthouse: Acessibilidade 100, Boas práticas 100, SEO 100; zero erros de console; todos os botões do app ≥ 44×44px em 390×844; sem overflow horizontal. Checagens estáticas: zero `transition: all`, `scale(0)` e `color-mix(in oklch`.

## 8. Próxima fase
Importar `tokens.css`/`components.css` em `libs/design-system` (Angular 21 zoneless) e transformar cada bloco `.mc-*` em componente standalone com stories no Storybook.

---

# 08 — Linguagem do dia a dia e Heurísticas de Design

O app é para quem mora na casa, não para engenheiros. **Regra de ouro: nenhuma tela mostra sigla, código ou termo de rede.** Detalhes técnicos existem só na engenharia (docs 00–06).

## 1. Glossário (linguagem ubíqua)

| Conceito técnico (nunca na tela) | Como falamos no app |
| --- | --- |
| Live view / stream | **Ao vivo** |
| Timeline de eventos IA / YOLO / Gemini | **Histórico** de **alertas**, com um **resumo** em uma frase |
| Detecção `person` / `pet` | **Pessoa** / **Pet** |
| PTZ | **Mover câmera** |
| Presets | **Posições salvas** |
| Auto-cruise | **Patrulha automática** |
| Snapshot | **Foto** |
| Clipe 15s com pré-buffer | **Gravar** (guarda 5 s antes e 10 s depois) |
| Intercom / talkback | **Falar** |
| Night mode | **Visão noturna** |
| Flip / mirror | **Virar imagem** / **Espelhar imagem** |
| Motion detection | **Avisar sobre movimento** |
| Web Push | **Avisos no celular** |
| Relay / P2P / FPS | "**Conexão lenta**" só quando atrapalhar; nunca números |
| Offline | **Sem conexão** + botão **Tentar de novo** |
| Settings | **Ajustes** |

Mensagens sempre dizem **o que aconteceu** e **o que fazer**: "Câmera sem conexão. Verifique se ela está ligada e no Wi-Fi."

## 2. Heurísticas de Nielsen aplicadas

1. **Visibilidade do estado:** linha de status sob o nome ("Ao vivo agora", "Reconectando…"), selo no vídeo e sirene com borda vermelha.
2. **Linguagem do usuário:** glossário acima.
3. **Controle e liberdade:** soltar o botão de falar para; sirene com botão "Desligar" sempre visível; fechar com X, Esc, arrastar ou tocar fora.
4. **Consistência:** mesmo ícone + mesmo rótulo em toda a tela; 3 abas fixas (Ao vivo, Histórico, Ajustes).
5. **Prevenção de erros:** salvar posição exige segurar 0,7 s (toque comum só vai até a posição).
6. **Reconhecimento > memória:** ícone sempre com texto embaixo; miniatura em cada alerta.
7. **Flexibilidade:** setas do teclado movem a câmera; segurar para salvar é atalho de especialista.
8. **Design minimalista:** vídeo em destaque, 4 ações principais; o resto fica em Ajustes.
9. **Ajudar a se recuperar de erros:** mensagens com ação ("Tentar de novo").
10. **Ajuda:** textos de apoio curtos sob os títulos ("Segure para salvar a posição atual").

## 3. Referências de mercado

- **Google Nest / Home:** vídeo no topo, histórico em linha do tempo, poucas ações.
- **Ring / Wyze:** barra de ações redondas com rótulo (Falar, Foto, Gravar, Sirene) logo abaixo do vídeo.
- **Apple Home:** Ajustes em listas agrupadas, interruptores grandes.
- **UniFi Protect:** alertas com miniatura, tipo (pessoa/pet) e horário.

## 4. Apple HIG — Interação Direta no Viewport (Nunca Esconder o Vídeo)

Seguindo os princípios de **Deference (Deferência)** e **Direct Manipulation (Manipulação Direta)** do Apple Human Interface Guidelines (*Apple Home / Liquid Glass*):
- **Toggles dentro do viewport da câmera:** cápsula translúcida (*Liquid Glass*, `backdrop-filter: blur(24px) saturate(180%)`) no topo direito do vídeo com **Som**, **Visão noturna** e **Ajustes da imagem**.
- **Inspetor flutuante não-modal (zero escurecimento da tela):** ao abrir *Ajustes da imagem* (*Visão noturna*, *Virar imagem*, *Espelhar imagem*, *Patrulha automática*, *Setas na imagem* e *Qualidade*), o painel abre de forma não-modal no canto do viewport (no desktop) ou imediatamente abaixo do vídeo (no celular estreito), **sem backdrop escuro** — permitindo ver a mudança ao vivo na câmera no exato instante em que o interruptor é acionado.
- **Manipulação direta na imagem:** arrastar o dedo/mouse diretamente sobre o vídeo ou tocar nas setas translúcidas nas bordas move a câmera sem sair do vídeo.

## 5. Estrutura de telas

- **Celular:** vídeo com toggles no viewport + barra de ações redondas (*Falar, Foto, Gravar, Sirene*) + *Posições salvas* + barra de abas fixa embaixo (polegar alcança).
- **Computador:** menu lateral estreito à esquerda; vídeo grande com HUD *Liquid Glass* + *Posições salvas* e *Mover câmera* ao lado.
- Alvos de toque ≥ 44 px, texto base 16 px, contraste AA (Lighthouse Accessibility 100/100).

---

# 09 — Streaming de Vídeo 1080p, Zero-Reencode (FFmpeg/go2rtc) e iOS Safari MSE

Este documento detalha todos os ajustes de engenharia de mídia que transformaram um stream travado em **`480×272 @ 0.6 fps`** (modo preview) em **Full HD `1920×1080 @ ~12.5 fps`** com **~70–160 ms de latência** funcionando em Desktop e iPhone Safari.

---

## 1. A Descoberta Crítica no Firmware `MDY2500` (`FW 2.0.7.9`)

### 1.1 Polaridade Invertida do `IOTYPE_VTECH_IS_LIVE_SHOW_REQ (0x719)`
Ao desmontar `classes.dex` do app oficial (`hellosecurity-DIY`), analisamos três métodos:
- `LiveViewNewActivity::quit` → chama `SMsgAVIoctrlIsLiveShowReq.parseContent(0, 1)` → **`struct.pack("<II", 0, 1)`**
- `MultiViewActivity::IntentLiveView` → chama `parseContent(0, 0)` → **`struct.pack("<II", 0, 0)`**
- `LiveViewNewActivity$o::run` → chama `parseContent(0, 0)` → **`struct.pack("<II", 0, 0)`**

**O que estava errado:** Enviar `(0, 1)` no início da conexão literalmente avisava a câmera *"o usuário saiu do Live View — entre no modo preview econômico (`480×272 @ 0.6 fps`)"*.
**Correção aplicada em `tutk_client.py`:**
- Ao conectar e ao trocar qualidade: enviar `0x719` com `struct.pack("<II", 0, 0)`.
- Ao desconectar (`_close_session`): enviar `0x719` com `struct.pack("<II", 0, 1)` para encerrar a sessão de forma limpa.

### 1.2 Mapeamento Real de Resoluções (`IOTYPE_SET_STREAMCTRL_REQ = 0x320`)
Medido empiricamente com `ffprobe` diretamente no hardware `MDY2500`:

| Valor (`quality`) | Resolução Real | Perfil H.264 | FPS Médio | Bitrate Médio | Rótulo na UI |
|---|---|---|---|---|---|
| **`0`** | **`1920 × 1080` (Full HD)** | High | ~12.4 fps | ~320 kbps | **Alta** (padrão) |
| **`1`** | **`1280 × 720` (HD)** | High | ~12.4 fps | ~140 kbps | **Auto** |
| `2` | *(não suportado pela firmware)* | — | 0 fps | 0 kbps | — |
| **`3`** | **`848 × 480` (SD)** | High | ~12.3 fps | ~98 kbps | **Eco** |

> **Lição de engenharia:** Nunca confie apenas em enums genéricos do SDK TUTK (`1=MAX..5=MIN`). Fabricantes OEM (VTech/Motorola) frequentemente redefinem índices de stream no firmware — sempre valide com `ffprobe` no bitstream real.

---

## 2. Pipeline Zero-Reencode (`TUTK → FFmpeg → go2rtc → Browser`)

```mermaid
flowchart LR
  CAM["MDY2500 (H.264 High 1080p)"] -->|"TUTK IOTC/AVAPI (P2P/Relay)"| PY["tutk_client.py (Python ctypes)"]
  PY -->|"pipe:0 (a partir do 1º Keyframe)"| FF["FFmpeg (-c:v copy, zero transcode)"]
  FF -->|"RTSP over TCP (127.0.0.1:8554)"| GO["go2rtc"]
  GO -->|"WebSocket MSE (fMP4) via Caddy TLS"| WEB["Angular 21 PWA (Desktop & iOS Safari)"]
```

### 2.1 Por que Zero-Reencode (`-c:v copy`)?
- A câmera já entrega **H.264 Annex-B** (`codec_id == 0x4E`).
- Transcodificar 1080p em CPU numa VM `t2a-standard-1` (1 vCPU ARM64) consumiria ~80–100% de CPU e adicionaria 300–600 ms de latência.
- Com `-c:v copy`, o FFmpeg apenas empacota os NAL units H.264 em pacotes RTP/RTSP sem decodificar nem recodificar — uso de CPU cai para **< 3%**.

### 2.2 Os 3 Ajustes Essenciais do FFmpeg para 1080p Sem Queda
1. **Sincronização no Primeiro Keyframe (`_seen_keyframe`):**
   - Frames P/B recebidos antes do primeiro IDR (`flags == 1`) não possuem cabeçalhos SPS/PPS.
   - Se o FFmpeg receber frames P antes de um IDR, ele falha com `non-existing PPS 0 referenced` e `dimensions not set`, enviando um SDP vazio ao `go2rtc` (que gera um fMP4 placeholder de `128×96`).
   - **Solução:** Descartar frames até `flags == 1` (`self._seen_keyframe = True`) antes de chamar `_push_h264(frame)`.
2. **`-probesize 131072` (128 KB) e `-analyzeduration 500000` (0.5 s):**
   - Um keyframe 1080p frequentemente excede 16 KB (`probesize 16384`). Aumentar para `131072` permite que o FFmpeg leia SPS + PPS + IDR completo de primeira, sem reiniciar o processo.
3. **Baixa Latência Determinística:**
   - `-fflags +nobuffer+discardcorrupt+genpts -flags low_delay -use_wallclock_as_timestamps 1`
   - `-rtsp_transport tcp` (evita perda de pacotes UDP em loopback e simplifica NAT/Docker).

### 2.3 Buffer TUTK
- `avClientSetMaxBufSize(2000)` (2 MB): garante folga para keyframes 1080p sem truncamento.
- `avClientCleanVideoBuf(av_idx)` antes de `0x1FF` (START_VIDEO) e ao trocar qualidade (`set_quality`): evita entregar frames antigos em fila.

---

## 3. Reprodução Nativa no iPhone (iOS Safari `ManagedMediaSource`)

O Safari no iOS não expõe a API clássica `window.MediaSource` em iPhones — ele usa **`window.ManagedMediaSource`** (introduzida no iOS 17.1+), que possui regras rígidas de gerenciamento de energia e AirPlay:

1. **Detecção Dual:**
   ```ts
   const MediaSourceCtor = window.MediaSource ?? (window as unknown as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource;
   ```
2. **Obrigatório `disableRemotePlayback = true` ANTES de atribuir `video.src`:**
   - Sem isso, o `ManagedMediaSource` recusa anexar o stream no iOS Safari porque o sistema reserva o elemento `<video>` para AirPlay.
3. **Autoplay no iOS exige `muted` + `playsinline` + `autoplay`:**
   - Iniciar o vídeo mutado (`video.muted = true`) permite reprodução imediata sem bloqueio de gesto do usuário.
4. **Live-Edge Chasing (`< 160 ms`):**
   - Sempre que `buffered.end - currentTime > 0.35s`, avançar `currentTime = buffered.end - 0.12` para manter o vídeo colado no tempo real (fundamental para o arraste PTZ não parecer atrasado).
5. **Prevenção de Vazamento de Memória:**
   - Chamar `URL.revokeObjectURL(url)` ao encerrar ou reconectar o WebSocket MSE.

---

## 4. Tabela Completa de IOCTLs Confirmados (`MDY2500`)

| Comando | Hex | Payload (`struct`) | Função |
|---|---|---|---|
| `START_VIDEO` | `0x1FF` | `8 bytes \x00` | Inicia envio de frames H.264 |
| `STOP_VIDEO` | `0x2FF` | `8 bytes \x00` | Para envio de vídeo |
| `SET_STREAMCTRL` | `0x320` | `<IB3s` (`0, q, 0`) | `q=0` (1080p), `q=1` (720p), `q=3` (480p) |
| `GET_STREAMCTRL` | `0x322` → `0x323` | `8 bytes \x00` | Lê nível de qualidade atual |
| `DEVINFO` | `0x330` → `0x331` | `8 bytes \x00` | Modelo, vendor, firmware, SD card |
| `SET_ENV` | `0x360` | `<IB3s` (`0, mode, 0`) | Ambiente (`3=night`, `0=indoor`) |
| `SET_VIDEOMODE` | `0x370` | `<IB3s` (`0, mode, 0`) | Flip (`1`) / Mirror (`2`) / Ambos (`3`) |
| `CRUISE_START/STOP` | `0x600` / `0x601` | `<IB3s` (`0, 1, 0`) | Patrulha horizontal automática |
| `GET_NIGHT_MODE` | `0x713` → `0x714` | `<I4s` (`0, 0`) | Status real do IR/Visão Noturna |
| `SET_NIGHT_MODE` | `0x715` → `0x716` | `<IBB2s` (`0, on, lvl, 0`) | Liga/desliga Visão Noturna + IR |
| `IS_LIVE_SHOW` | `0x719` | `<II` (`0, 0` live / `0, 1` quit) | **Destrava 1080p Full Live View** |
| `SET_SIREN` | `0x745` | `<IB3s` (`0, 1|0, 0`) | Dispara/silencia sirene interna |
| `PTZ_CMD` | `0x1001` | `<BBBBBB2s` (`ctrl, speed=12, ...`) | 8 direções + stop |
| `CLIENT_RECV_READY` | `0x7F000002` | `8 bytes \x00` | Sinaliza cliente pronto para receber |

---

# 10 — VM ARM64, Deploy em Produção, Hard Caps e Observabilidade no GCP

Este guia documenta a infraestrutura real em produção no projeto GCP **`motocam-studio-203`**, incluindo a criação da VM ARM64 para rodar bibliotecas Android nativas, automação de deploy, limites de custo (Hard Caps) e observabilidade remota dentro do Free Tier.

---

## 1. Topologia de Produção

| Camada | Serviço GCP | Especificação | URL / Endereço |
|---|---|---|---|
| **Frontend PWA** | Firebase Hosting | Angular 21 Zoneless (`77.86 kB` transfer) | `https://motocam-studio-203.web.app` |
| **API Backend** | Cloud Run (`.NET 9`) | `us-central1`, `min=0`, `max=1`, `1 vCPU`, `512Mi` | `https://motocam-api-g7nz2iwuaa-uc.a.run.app` |
| **Bridge TUTK + Vídeo** | Compute Engine ARM64 | `t2a-standard-1` (`us-central1-a`), Ubuntu 24.04 ARM64 | `https://104-155-164-177.nip.io` (`104.155.164.177`) |
| **Segredos** | Secret Manager | `bridge-internal-secret`, `alexa-skill-secret`, `api-access-token` | Injetados em runtime |
| **Imagens Docker** | Artifact Registry | `us-central1-docker.pkg.dev/.../motocam` | Cleanup policy: mantém apenas 2 imagens |
| **Gravações (opcional)** | Cloud Storage (GCS) | Bucket dedicado | Lifecycle: auto-delete após 30 dias |
| **Observabilidade** | Cloud Monitoring + Ops Agent | Dashboard + Uptime Check (5 min) | Free Tier (~$0/mês) |

---

## 2. Por que uma VM ARM64 (`t2a-standard-1`) + Termux Docker?

As bibliotecas proprietárias extraídas do APK (`libTUTKGlobalAPIs.so`, `libIOTCAPIs.so`, `libAVAPIs.so`) são binários **Android AArch64 (ARM64) compilados contra Bionic libc**, não glibc Linux!

1. **Por que ARM64 nativo (`t2a-standard-1`, Ampere Altra)?**
   - Em uma VM `x86_64`, rodar binários ARM64 exigiria emulação `qemu-user-static`, gerando instabilidade em threads UDP/P2P e overhead alto.
   - Na `t2a-standard-1` (ARM64 nativo), o código de máquina executa diretamente no silício — latência mínima e ~2% de CPU.
2. **Por que `termux/termux-docker:aarch64`?**
   - Fornece o linker Android Bionic (`/system/bin/linker64`) e a runtime C++ Android (`libc++_shared.so`) dentro de um container leve.
   - **Truque essencial do Dockerfile:**
     ```dockerfile
     ln -sf /data/data/com.termux/files/usr/lib/libc++_shared.so /data/data/com.termux/files/usr/lib/libstdc++.so
     ```
     E no `CMD`:
     ```dockerfile
     CMD ["bash", "-c", "LD_LIBRARY_PATH=/opt/tutk:/data/data/com.termux/files/usr/lib python3 -u /app/server.py"]
     ```
     *(Necessário porque o `/entrypoint.sh` do Termux sobrescreve `LD_LIBRARY_PATH` se definido apenas via `ENV`.)*
3. **Permissões obrigatórias na VM:**
   - `chmod -R a+rX ~/motocam-bridge/libs` (garante leitura das `.so` pelo usuário interno do container Termux).
   - `chmod 777 ~/motocam-bridge/recordings` (permite escrita de snapshots/clips montados em `./recordings:/app/recordings`).

---

## 3. Stack na VM (`docker-compose.yml` + Caddy TLS + go2rtc)

A VM executa 3 containers em `network_mode: host` (ou rede interna + portas 80/443):
1. **`bridge` (`tutk-bridge-python`):**
   - Mantém sessão persistente TUTK com a `MDY2500` em modo P2P/Relay.
   - Expõe API interna na porta `8000` protegida por header `X-Bridge-Secret` (comparação constante HMAC).
   - Empurra H.264 1080p para `rtsp://127.0.0.1:8554/mdy2500`.
2. **`go2rtc`:**
   - Recebe o stream RTSP e serve WebSocket MSE (`ws://127.0.0.1:1984/api/ws?src=mdy2500`) com suporte simultâneo a múltiplos clientes sem abrir novas sessões na câmera.
3. **`caddy`:**
   - Proxy reverso HTTPS automático com Let's Encrypt usando o domínio DNS dinâmico gratuito `104-155-164-177.nip.io`.
   - Expõe `wss://104-155-164-177.nip.io/api/ws` (stream) e `https://104-155-164-177.nip.io/api/*` (API protegida por segredo, chamada apenas pelo Cloud Run).

---

## 4. Fluxo Completo de Deploy (Reproduzível)

### 4.1 Bridge na VM ARM64
```bash
gcloud compute scp services/tutk-bridge-python/tutk_client.py \
  motocam-bridge-arm64:~/motocam-bridge/tutk_client.py \
  --zone=us-central1-a --project=motocam-studio-203

gcloud compute ssh motocam-bridge-arm64 --zone=us-central1-a --project=motocam-studio-203 \
  --command="cd ~/motocam-bridge && sudo docker compose up -d --build --force-recreate"
```

### 4.2 API `.NET 9` no Cloud Run
```bash
gcloud builds submit services/api-dotnet \
  --tag us-central1-docker.pkg.dev/motocam-studio-203/motocam/api-dotnet:latest \
  --project=motocam-studio-203

gcloud run deploy motocam-api \
  --image us-central1-docker.pkg.dev/motocam-studio-203/motocam/api-dotnet:latest \
  --region us-central1 --project motocam-studio-203 --quiet
```
> **Atenção:** Sempre manter `services/api-dotnet/.dockerignore` contendo `bin/` e `obj/` para evitar que artefatos macOS/arm64 locais quebrem o build Linux no Cloud Build.

### 4.3 Frontend Angular 21 no Firebase Hosting
```bash
npm run build
# Gera dist/web-angular/browser/config.json com apiToken lido do Secret Manager (nunca commitar!)
firebase deploy --only hosting --project motocam-studio-203
```

---

## 5. Proteções de Custo (Hard Caps & FinOps)

Definidas em `infra/terraform/main.tf`:
- **Billing Budget Cap:** Orçamento de `300` (na moeda da conta de faturamento) com alertas automáticos em **25%, 50%, 80% e 100%**.
- **Cloud Run Hard Caps:** `min_instance_count = 0` (escala a zero sem uso), `max_instance_count = 1` (impede explosão de instâncias em caso de loop/DDoS), `cpu = 1`, `memory = 512Mi`, `timeout = 30s`.
- **Artifact Registry Cleanup Policy:** mantém apenas as **2 imagens mais recentes** (`keep-only-2-images`).
- **GCS Lifecycle:** remove gravações automaticamente após **30 dias**.

---

## 6. Observabilidade Mínima Remota (Free Tier ~$0/mês)

Configurada em `infra/monitoring/`:
1. **Google Cloud Ops Agent (`ops-agent-config.yaml`) na VM ARM64:**
   - Coleta métricas de host (`hostmetrics` a cada `60s`): CPU, RAM usada %, Disco usado %, Rede.
   - Filtra logs ruidosos (`HealthCheck`, `OPTIONS /api/`) para manter o volume bem abaixo do limite gratuito de 50 GiB/mês do Cloud Logging.
2. **Dashboard Unificado (`dashboard.json`):**
   - Nome: **MotoCam Studio — VM & Cloud Run**
   - Painéis: CPU da VM, Memória %, Disco %, Tráfego de Rede (Bytes/s enviado/recebido — ideal para monitorar egress do 1080p), Requisições/min e Latência p95 do Cloud Run.
3. **Uptime Check Gratuito (`MotoCam API Health`):**
   - Monitora `https://motocam-api-g7nz2iwuaa-uc.a.run.app/health` a cada 5 minutos (free tier = 1 milhão de execuções/mês).

---

# 11 — Troubleshooting & Lições Aprendidas (Post-Mortem Real)

Registro de todos os problemas reais encontrados durante a construção, engenharia reversa, tuning de vídeo, design mobile e deploy do **MotoCam Studio** — com causa raiz e solução exata para consulta rápida.

---

## 1. Câmera travada em `480×272 @ 0.6 fps` (Modo Preview)
- **Sintoma:** Imagem extremamente borrada e travando a menos de 1 quadro por segundo, parecida com a miniatura da tela inicial do app original.
- **Causa raiz:** Estávamos enviando `IOTYPE_VTECH_IS_LIVE_SHOW_REQ (0x719)` com payload `(0, 1)`. Ao desmontar `LiveViewNewActivity::quit` no `classes.dex`, descobrimos que `(0, 1)` significa **sair do Live View**; entrar/manter Live View exige **`(0, 0)`**. Além disso, na `MDY2500`, `quality=0` é `1920×1080` e `quality=1` é `1280×720`.
- **Solução:** Alterar `0x719` para `struct.pack("<II", 0, 0)` na conexão e `0x320` para `quality=0` (1080p). Resultado: **`1920×1080 @ 12.5 fps`**.

## 2. Vídeo aparecendo como `128×96` ou falhando no primeiro arranque em 1080p
- **Sintoma:** FFmpeg emitia `non-existing PPS 0 referenced`, `unspecified pixel format`, `dimensions not set` e o browser recebia um fMP4 de `128×96`.
- **Causa raiz:**
  1. Frames P estavam sendo enviados ao FFmpeg antes do primeiro Keyframe (IDR com SPS/PPS).
  2. `-probesize 16384` (16 KB) era menor que um único keyframe 1080p (~40 KB).
- **Solução:** Aguardar `flags == 1` (`self._seen_keyframe = True`) antes de enviar bytes ao FFmpeg e aumentar para `-probesize 131072 -analyzeduration 500000`.

## 3. Vídeo não carregava no iPhone (iOS Safari)
- **Sintoma:** Funcionava no Chrome Desktop, mas ficava tela preta/sem imagem no iPhone.
- **Causa raiz:** iOS Safari usa `ManagedMediaSource` (em vez de `MediaSource`) e bloqueia reprodução se `video.disableRemotePlayback = true` não for setado **antes** de `video.src = URL.createObjectURL(ms)` ou se o vídeo tentar dar autoplay com áudio habilitado.
- **Solução:** Suportar `window.MediaSource ?? window.ManagedMediaSource`, setar `video.disableRemotePlayback = true` antes de `src`, iniciar mutado (`muted`, `autoplay`, `playsinline`) e fazer live-edge chasing `< 160ms`.

## 4. Painel `Imagem` cortado e sem rolagem no iPhone Pro Max
- **Sintoma:** Ao tocar no botão `Imagem` no iPhone Pro Max, o painel abria por cima do vídeo e ficava cortado sem permitir rolar até os controles inferiores.
- **Causa raiz:** `<aside id="vp-inspector">` estava aninhado dentro de `<div class="video">` que possui `overflow: clip; touch-action: none` (para suportar drag-to-pan sem rolar a página).
- **Solução:** Mover `<aside id="vp-inspector">` para fora de `.video` (irmão dentro de `.video-shell`). No desktop (`> 640px`) continua flutuando em glassmorphism; no mobile (`≤ 640px`) renderiza no fluxo normal diretamente abaixo do vídeo, 100% visível e clicável.

## 5. `dlopen failed: library "libstdc++.so" not found` no Container Termux
- **Sintoma:** Python `ctypes.CDLL("/opt/tutk/libTUTKGlobalAPIs.so")` falhava ao carregar dependências C++.
- **Causa raiz:** Bibliotecas TUTK Android linkam contra `libstdc++.so`, enquanto o Termux moderno fornece `libc++_shared.so`; além disso, o `/entrypoint.sh` do Termux limpa `LD_LIBRARY_PATH`.
- **Solução:** Criar symlink `ln -sf .../libc++_shared.so .../libstdc++.so` no Dockerfile e passar `LD_LIBRARY_PATH=/opt/tutk:/data/data/com.termux/files/usr/lib` diretamente no `CMD`.

## 6. Cloud Build `.NET 9` falhando por causa de `bin/` e `obj/` locais
- **Sintoma:** `gcloud builds submit services/api-dotnet` falhava com erros de caminho/SDK.
- **Causa raiz:** O tarball enviado ao Cloud Build incluía `bin/` e `obj/` compilados localmente no macOS.
- **Solução:** Criar `services/api-dotnet/.dockerignore` ignorando `bin/` e `obj/`.

## 7. Terraform `google_billing_budget` retornando HTTP 400
- **Sintoma:** `terraform apply` falhava ao criar o Budget Cap de $300.
- **Causa raiz:** A API de Billing Budget exige `projects/<PROJECT_NUMBER>` (não `project_id`) em `budget_filter.projects` e rejeita `currency_code = "USD"` quando a conta de faturamento é em `BRL`.
- **Solução:** Usar `data "google_project" "current" {}` (`projects/${data.google_project.current.number}`) e omitir `currency_code` para herdar a moeda nativa da conta.

## 8. `firebase deploy` subindo sem `config.json` após `npm run build`
- **Sintoma:** PWA em produção dava 404 em `/config.json` e tentava conectar em `127.0.0.1:8000`.
- **Causa raiz:** `ng build` limpa `dist/web-angular/browser/` a cada compilação, e `config.json` (que contém o `apiToken`) não fica commitado no Git por segurança.
- **Solução:** Sempre gerar `dist/web-angular/browser/config.json` a partir do Secret Manager (`api-access-token`) imediatamente antes de rodar `firebase deploy --only hosting`.

## 9. Conflito de sessão única na `MDY2500`
- **Sintoma:** Quando o bridge local (Docker no Mac) e o bridge da VM GCP rodavam simultaneamente, o stream alternava ou caía.
- **Causa raiz:** O firmware da `MDY2500` prioriza uma única sessão ativa de controle/vídeo por vez.
- **Solução:** Parar o container local (`docker compose down`) sempre que subir ou testar a VM em produção (e vice-versa).

---

# 12 — Domain Model v2 (Zero Mocks, UX Apple Home/UniFi & Verificação CLS = 0)

Especificação gerada a partir do `/grill-with-docs` definindo o modelo de domínio real (100% sem mocks), a arquitetura de UX inspirada em **Apple Home / UniFi Protect**, e a pirâmide de testes locais (`Unit + E2E + CLS = 0`) antes de qualquer deploy em produção.

---

## 1. Bounded Contexts & Entidades Reais (Zero Mocks)

```mermaid
classDiagram
  class CameraDevice {
    +string nickname
    +string model
    +string firmware
    +bool connected
    +int storageTotalMb
    +int storageFreeMb
    +CameraSettings settings
  }
  class CameraSettings {
    +int quality "0=1080p, 1=720p, 3=480p"
    +int videoMode "bit0=flip, bit1=mirror"
    +int motionSensitivity "0=off, 25=low, 60=med, 90=high"
    +bool nightMode
    +bool audioEnabled
  }
  class RecordingClip {
    +string name
    +int sizeBytes
    +string createdAt
    +string videoUrl
    +string kind "manual | motion"
  }
  class SavedPosition {
    +int slot "1..4"
    +string label
  }
  CameraDevice "1" *-- "1" CameraSettings
  CameraDevice "1" --> "*" RecordingClip
  CameraDevice "1" --> "1..4" SavedPosition
```

### Regras de Invariância (Zero Mocks)
1. **Nenhum dado fictício na UI:** `alerts` mockados (`evt-1..evt-4`), botões falsos (`Pessoas da casa`, `Alexa` placeholder) e animações de patrulha fake são removidos.
2. **Conexão ativa por padrão:** o app inicia em `connecting`, sincroniza com o bridge/API (timeout 12 s para cold start) e reconecta automaticamente sem exigir ação manual.
3. **Empty states honestos:** quando não há gravações no DVR/SD, a aba Histórico e a faixa de clipes recentes exibem estado vazio claro com CTA direto *"Gravar clipe (15 s)"*.

---

## 2. Melhorias de UX (Inspiração Apple Home / UniFi Protect)

| Superfície | Comportamento Best-in-Class |
|---|---|
| **Viewport (`16:9` fixo)** | Duplo-toque ou pinch-to-zoom digital (`1× ↔ 2×`) com badge discreto `2×`; arraste faz PTZ em `1×` e pan digital em `2×`; fullscreen com auto-hide dos controles após 3 s; zero setas `.edge-ptz`. |
| **Áudio Real** | Botão de som liga/desliga `0x300/0x301` + desmuta `<video>`; botão **Falar** aciona `0x350/0x351` (talkback) + captura microfone (`getUserMedia`) enquanto pressionado. |
| **Painel `Imagem`** | Desktop: popover flutuante em glassmorphism. Mobile (`≤ 640px`): renderiza abaixo do vídeo sem clipping, com todos os controles (`Visão noturna`, `Virar`, `Espelhar`, `Patrulha`, `Botões de direção`, `Auto / Alta / Eco`). |
| **Clipes Recentes & Histórico** | Faixa compacta de clipes reais abaixo da barra de ações na tela Ao Vivo + lista completa na aba Histórico com player `<video controls>` nativo no `<dialog>`. |
| **Ajustes Reais** | Tema (`Escuro / Claro`), `Botões de direção`, **Detecção de movimento (`Desligada / Baixa / Média / Alta` → `0x324`)**, `Avisos no celular` (Web Push real) e telemetria de hardware (`Modelo`, `Firmware`, `Memória`). |

---

## 3. Contrato de Zero Layout Shift (`CLS = 0.000`)

| Causa Potencial de Shift | Fix na Fonte (CSS / Componente) |
|---|---|
| Status `Conectando…` aparece/desaparece e empurra o vídeo | `.page-head` reserva `min-height: 54px` (slot fixo para `.subline`). |
| Vídeo muda altura ao receber metadata `1920×1080` | `.video` com `aspect-ratio: 16 / 9; contain: layout style;`. |
| Abertura de `<dialog>` ou troca de aba remove scrollbar | `html { scrollbar-gutter: stable; }`. |
| Relógio / memória / zoom tremem ao mudar dígitos | `font-variant-numeric: tabular-nums` + `min-width` explícito. |
| Botão "Gravar" muda de largura durante gravação | Largura mínima fixa nos botões da dock. |
| Lista de gravações pula ao carregar | Skeletons com altura idêntica aos cards reais. |

---

## 4. Pirâmide de Verificação Local (`verify.md`)

1. **Unit Tests (rápidos, determinísticos):**
   - Frontend Angular + Design System (`Vitest`)
   - API `.NET 9` (`xUnit` — `dotnet test`)
   - Bridge Python (`pytest` — IOCTLs `0x719`, `0x320`, `0x324`, `0x300`, `0x350`, auth middleware)
2. **E2E + CLS Audit (`Playwright`):**
   - Desktop (`1440×900`) + iPhone Pro Max (`430×932`)
   - Slow 4G + cache desabilitado (`CDP Network.emulateNetworkConditions`)
   - Assertiva estrita: **`CLS === 0`**, zero mocks visíveis, fluxo completo (Ao Vivo → Zoom → Imagem → Gravações → Ajustes → Sensibilidade de Movimento).
3. **Gate de Produção:** Nenhum deploy ao GCP ocorre antes de todos os testes locais passarem e `verify.md` ser revisado pelo usuário.

---

# 13 — Domain Model v3: IA Híbrida (Pessoas & Pets), Alexa Real e Apple HomeKit (Scrypted)

Especificação gerada a partir do `/grill-with-docs` definindo a arquitetura real (zero mocks) para detecção inteligente de pessoas e pets via **Gemini Flash Vision**, integração **Amazon Alexa** (100% nuvem) e **Apple HomeKit Secure Video (HKSV)** via **Scrypted** na rede local do Mac (conversando via mDNS com a Apple TV).

---

## 1. Arquitetura Ponta a Ponta

```mermaid
flowchart LR
  CAM["MDY2500 (1080p H.264)"] -->|"TUTK P2P/Relay"| BR["TUTK Bridge (Python)"]
  BR -->|"RTSP TCP :8554"| GO["go2rtc"]
  BR -->|"1. Gate Movimento (IDR > 30%)"| AI["AiVisionClassifier (Gemini 2.5 Flash)"]
  AI -->|"2. JSON {labels, confidence, summary}"| API[".NET 9 API (/internal/webhooks/ai-event)"]
  AI -->|"Web Push VAPID"| PWA["MotoCam Studio PWA"]
  GO -->|"RTSP :8554"| SCR["Scrypted (Docker Mac LAN, host mDNS)"]
  SCR -->|"HAP / HKSV (mDNS LAN)"| ATV["Apple TV (Hub HomeKit) + App Casa"]
  GO -->|"RTSPS TLS"| ALX["Alexa Smart Home Skill (AWS Lambda)"]
  ALX -->|"CameraStream + MotionSensor"| ECHO["Echo Show / App Alexa"]
```

---

## 2. Pipeline de IA Híbrida (Custo ~$0)

1. **Gate 1 — Filtro de Movimento Local (`$0`):**
   - Monitora saltos de tamanho em keyframes H.264 IDR (`ratio > 1.30`) com cooldown configurável (`45s`).
   - Evita chamar a API de visão quando a cena está parada.
2. **Gate 2 — Classificação Semântica (`Gemini 2.5 Flash`):**
   - Envia `latest_snapshot.jpg` (~60 KB) em Base64 para `generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` com `responseMimeType: "application/json"`.
   - Schema de resposta estrito:
     ```json
     {
       "labels": ["person", "pet"],
       "confidence": 0.92,
       "summary": "Uma pessoa entrou na sala carregando uma mochila."
     }
     ```
   - Respeita as preferências do usuário (`ai_enabled`, `alert_people`, `alert_pets`).
   - Grava automaticamente um clipe MP4 de 15 s, persiste o evento (com `id`, `labels`, `confidence`, `summary`, `clip_name`, `created_at`) e dispara notificação Web Push.
3. **Teste Sob Demanda (`POST /api/ai/analyze`):**
   - Permite testar a IA em 1 clique direto na aba **Histórico** do app, analisando o snapshot atual da câmera imediatamente.

---

## 3. Apple HomeKit Secure Video via Scrypted (Rede Local do Mac)

- **Arquivo:** `infra/homekit/docker-compose.scrypted.yml`
- **Por que no Mac (LAN):** O Apple HomeKit (HAP) exige multicast mDNS (`UDP 5353`) na mesma rede Wi-Fi da **Apple TV (Hub HomeKit)**.
- **Fluxo de configuração após subir o container:**
  1. Abrir `http://127.0.0.1:11080` (ou `https://localhost:10443`).
  2. Instalar plugins **RTSP Camera Plugin** e **HomeKit**.
  3. Adicionar câmera RTSP apontando para `rtsp://127.0.0.1:8554/mdy2500` (local) ou para o RTSP autenticado da VM GCP quando em nuvem.
  4. Ativar a extensão **HomeKit** na câmera e escanear o **QR Code** no app **Casa** do iPhone (a Apple TV assume automaticamente como Hub para acesso remoto e gravação **HKSV no iCloud+**).

---

## 4. Amazon Alexa Smart Home Skill (100% Nuvem)

- **Diretivas suportadas em `alexa-skill/index.mjs`:**
  - `Alexa.Discovery` → anuncia `Alexa.CameraStreamController` (`1920×1080`, H.264/AAC, RTSP) + `Alexa.MotionSensor` (`proactivelyReported: true` para rotinas Alexa quando pessoa/pet for detectado).
  - `Alexa.CameraStreamController.InitializeCameraStreams` → devolve o stream RTSPS TLS da câmera.
  - `Alexa.ReportState` → reporta conectividade e estado do sensor de movimento.
- **Passos para vincular na sua conta Amazon (após deploy em produção):**
  1. Criar uma **Smart Home Skill** em `developer.amazon.com/alexa/console/ask`.
  2. Configurar **Account Linking** com **Login with Amazon (LWA)** gratuito.
  3. Fazer deploy de `alexa-skill/index.mjs` em um **AWS Lambda** (Node.js 20, região `us-east-1`, gratuito no Always Free Tier) com `MOTOCAM_API_URL` e `ALEXA_SKILL_SECRET`.
  4. Ativar a skill no app Alexa → *"Alexa, descubra meus dispositivos"* → *"Alexa, mostre a Câmera apto 203"*.

---

# 14 — Arquitetura Multi-Cloud (GCP + AWS Rekognition), FinOps e Automação Segura

Este capítulo cataloga toda a jornada multi-cloud que integrou **Google Cloud Platform (`motocam-studio-203`)** e **Amazon Web Services (`086046210989`, `us-east-2`)** para entregar detecção inteligente de **Pessoas e Pets** em tempo real usando **Amazon Rekognition** com assinatura **AWS SigV4 zero-dependência** e controles estritos de custo.

---

## 1. Por que Multi-Cloud (GCP + AWS)?

```mermaid
flowchart LR
  CAM["MDY2500 (1080p H.264)"] -->|"TUTK P2P/Relay"| VM["GCP VM ARM64 (t2a-standard-1)"]
  VM -->|"RTSP/MSE + Caddy TLS"| PWA["Firebase Hosting (Angular 21 PWA)"]
  VM -->|"HTTPS + AWS SigV4 (DetectLabels)"| REK["AWS Rekognition (us-east-2)"]
  REK -->|"Labels + Contagem + Confiança"| VM
  VM -->|"Webhook X-Bridge-Secret"| CR["GCP Cloud Run (.NET 9 API)"]
  VM -->|"RTSPS TLS :8322 (Let's Encrypt)"| ALX["AWS Lambda (Alexa Skill)"]
  VM -->|"RTSP (LAN)"| SCR["Scrypted (Mac LAN → Apple TV HKSV)"]
```

### Decisão Técnica (Por que Amazon Rekognition em vez de Gemini API?)
1. **Descoberta de Faturamento:** Créditos Free Trial do GCP cobrem Compute Engine, Cloud Run, Secret Manager e Cloud Monitoring, mas a API do Google AI Studio (`generativelanguage.googleapis.com`) exige créditos pré-pagos separados (`HTTP 402`).
2. **Validação na AWS (`us-east-2`):** Na nova conta AWS, testamos tanto **Amazon Bedrock (`us.amazon.nova-lite-v1:0`)** quanto **Amazon Rekognition (`us-east-2`)** — ambos liberados e cobertos pelos créditos AWS + Free Tier.
3. **Escolha pelo Amazon Rekognition (`DetectLabels`):**
   - Especializado em visão computacional para câmeras de segurança (~200 ms de latência).
   - Retorna **labels estruturados + contagem exata de instâncias (`Instances`) + nível de confiança** (`Person`, `Dog`, `Cat`, `Pet`, objetos da cena).
   - **Custo:** 1.000 imagens grátis/mês no Free Tier, depois `$0,001` por imagem (até 50.000 análises dentro do orçamento de `$50/mês`).

---

## 2. Segurança: Princípio do Menor Privilégio (IAM + Secret Manager)

Nunca colocamos chaves administrativas na VM do GCP. O fluxo adotado foi:
1. **Usuário CLI (`motocam-cli`):** usado apenas no Mac local (`~/.aws/credentials`, `chmod 600`, CSV apagado após importação).
2. **Usuário dedicado de produção (`motocam-rekognition`):** possui **uma única inline policy** (`RekognitionDetectLabelsOnly`) permitindo exclusivamente `rekognition:DetectLabels`:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["rekognition:DetectLabels"], "Resource": "*" }
     ]
   }
   ```
3. **Armazenamento no GCP Secret Manager:**
   - `aws-rekognition-access-key` e `aws-rekognition-secret-key` guardados no GCP Secret Manager com IAM binding para a Service Account do Cloud Run, e injetados via `stdin` (nunca via argumentos de linha de comando) no `.env` da VM ARM64.

---

## 3. AWS SigV4 Zero-Dependência em Python (`ai_vision.py`)

Como o bridge roda dentro de `termux/termux-docker:aarch64` (onde instalar `boto3` + `botocore` adicionaria ~80 MB e dependências pesadas), implementamos a assinatura **AWS Signature Version 4 (HMAC-SHA256)** diretamente com a biblioteca padrão (`hashlib`, `hmac`, `urllib.request`, `ssl`) em `services/tutk-bridge-python/ai_vision.py`:

- Endpoint: `https://rekognition.us-east-2.amazonaws.com/`
- Header alvo: `X-Amz-Target: RekognitionService.DetectLabels`
- Content-Type: `application/x-amz-json-1.1`
- CA Bundle Termux: `/data/data/com.termux/files/usr/etc/tls/cert.pem`
- **Pós-processamento semântico em PT-BR:**
  - Mapeia `Person`/`Human` → `person` (com contagem: *"1 pessoa"* / *"2 pessoas detectadas"*).
  - Mapeia `Dog`/`Cat`/`Pet` → `pet` (distinguindo *"Cachorro detectado"* vs *"Gato detectado"*).
  - Se a cena estiver sem pessoas/pets, resume os 3 principais objetos (*"Cena tranquila (Kitchen 95%, Refrigerator 92%)..."*).

---

## 4. FinOps Multi-Cloud (Limites de Gasto Ativos)

| Nuvem | Orçamento Configurado | Alertas | Proteções Extras |
|---|---|---|---|
| **Google Cloud (`motocam-studio-203`)** | **300** (moeda da conta, créditos trial) | 25%, 50%, 80%, 100% | Cloud Run `min=0, max=1, 512Mi`; Artifact Registry keep-2; GCS lifecycle 30 dias; Ops Agent Free Tier |
| **AWS (`086046210989`)** | **`MotoCam-Max-50-USD` ($50/mês)** | 25%, 50%, 80%, 100% + Forecast 100% | Rekognition Free Tier (1.000 imgs/mês); Gate de movimento local (cooldown 60s) evita chamadas ociosas |

---

## 5. Status da Alexa Smart Home & Aprendizado sobre SCP de Regiões

- **Skill `MotoCam Studio`** (`amzn1.ask.skill.eb4d7959-5906-46a1-80de-e51559b662ef`) + **Login with Amazon (LWA)** + **RTSPS TLS (`104-155-164-177.nip.io:8322`)** + **Lambda `motocam-alexa-skill`** já estão construídos e validados.
- **Aprendizado prático:** Contas AWS Free Plan possuem uma **Service Control Policy (SCP)** restringindo Lambda a uma única região (`us-east-2`), enquanto a Alexa Smart Home exige `us-east-1`, `us-west-2` ou `eu-west-1`. Assim que a conta fizer upgrade para o Paid Plan, basta rodar:
  ```bash
  AWS_REGION=us-east-1 ALEXA_SKILL_ID="amzn1.ask.skill.eb4d7959-5906-46a1-80de-e51559b662ef" ./alexa-skill/deploy-lambda.sh
  ```

---

# MotoCam Studio — Verification Report (`verify.md`)

> **Ambiente:** 100% Local (nenhuma alteração enviada para produção GCP/Firebase nesta rodada).
> **Data:** 2026-12-25
> **Status Geral:** **VERIFIED (30/30 testes passando · CLS = 0.000 em Desktop e iPhone Pro Max · PWA Resume/Offline validado · Scrypted HomeKit ativo na LAN)**

---

## 1. Resumo Executivo da Verificação

| Camada | Runner | Comando | Resultado |
|---|---|---|---|
| **Build (Design System + Angular 21)** | Angular CLI | `npm run build` | **PASS** (`80.45 kB` transfer) |
| **Unit Tests — Frontend Angular** | Vitest 4 + jsdom | `npm test` | **8/8 PASS** |
| **Unit Tests — Backend `.NET 9`** | xUnit (`WebApplicationFactory`) | `dotnet test services/api-dotnet.Tests/MotoCam.Api.Tests.csproj` | **7/7 PASS** |
| **Unit Tests — Bridge Python + Gemini AI** | `unittest` | `python3 -m unittest discover -s services/tutk-bridge-python/tests -v` | **6/6 PASS** |
| **Unit Tests — Alexa Smart Home Skill** | Node Test Runner | `node --test alexa-skill/test/handler.test.mjs` | **3/3 PASS** |
| **E2E + CLS + PWA Lifecycle (Desktop `1440×900`)** | Playwright (`chrome`, Slow 4G, cache off) | `npm run test:e2e` | **3/3 PASS (CLS = 0.000)** |
| **E2E + CLS + PWA Lifecycle (iPhone Pro Max `430×932`)** | Playwright (`chrome`, Slow 4G, cache off) | `npm run test:e2e` | **3/3 PASS (CLS = 0.000)** |
| **Apple HomeKit (Scrypted LAN)** | Docker (`ghcr.io/koush/scrypted`) | `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:11080/` | **UP (`HTTP 302` → `https://localhost:10443`)** |

---

## 2. Auditoria de Layout Shift (Antes → Depois sob Slow 4G)

Testado com `Network.setCacheDisabled(true)` + Slow 4G (`400ms RTT`, `1.6 Mbps down / 750 Kbps up`) + chegada assíncrona de status e gravações (`350ms` delay):

| Etapa | CLS Medido (Mobile `430×932`) | Causa Raiz Encontrada | Correção Aplicada na Fonte |
|---|---|---|---|
| **Baseline inicial** | `0.0095` | `.card-head` crescia `22px` quando o botão `"Ver todas"` era montado após a resposta assíncrona de `/api/recordings`. | `min-block-size: var(--tap-min)` (`44px`) fixo em `.card-head`. |
| **Após 1º fix** | `0.0040` | `.clip-skeleton` tinha `56px` sem borda, enquanto `.clip-row` renderizava `62px` com `border: 1px` e `padding`. | Altura exata de `62px` + `border: 1px solid transparent` em `.clip-skeleton` e `block-size: 62px` em `.clip-row`. |
| **Outros focos prevenidos** | `0.0000` | `.subline` (`Conectando… → live`), `<dialog>` removendo scrollbar, e vídeo sem dimensão inicial. | `.page-head` `min-block-size: 56px` + `.subline[data-empty="true"] { visibility: hidden }`, `html { scrollbar-gutter: stable }`, `.video { aspect-ratio: 16 / 9; contain: layout style }`. |
| **Resultado Final** | **`0.0000`** | Zero shifts não-iniciados por input em load e em chegada assíncrona de dados. | Validado por `e2e/motocam.spec.ts` (`<= 0.001`). |

---

## 3. Cobertura Funcional Validada (Zero Mocks)

- **Zero Mocks na Aplicação:**
  - Removido `<canvas #simCanvas>` (cena falsa de sala) de `McVideoStageComponent`.
  - Removidos alertas mockados (`evt-1..evt-4`) de `App`.
  - Removidos botões placeholder (`Alexa`, `Pessoas da casa`, `Câmera local`) de **Ajustes**.
  - Empty state honesto em **Gravações recentes** e **Histórico** com CTA *"Gravar clipe (15 s)"*.
- **Bug de Concorrência Corrigido pelo E2E:**
  - `CameraBridgeService.ensureConfig()` agora compartilha uma única `configPromise`, evitando que chamadas paralelas em `ngOnInit()` (`getStatus` + `listRecordings`) executassem com `apiBase = ''`.
- **Features Reais de Hardware (`MDY2500` + UX Apple Home / UniFi):**
  - **Zoom Digital:** duplo-toque (`1× ↔ 2.0×`) e pinch-to-zoom 2 dedos (`1×..2.5×`) com pan digital e badge de reset.
  - **Fullscreen Auto-Hide:** HUD oculta suavemente após `3s` sem interação em tela cheia.
  - **Áudio Real & Talkback:** `POST /api/audio` (`0x300`/`0x301`) e `POST /api/talk` (`0x350`/`0x351`).
  - **Detecção de Movimento Real:** seletor `Desligada / Baixa / Média / Alta` (`0 / 25 / 60 / 90` → `0x324`).
  - **Gravações Reais:** listagem (`GET /api/recordings`), player `<video controls>` real no `<dialog>` e exclusão (`DELETE /api/recordings/{name}`).

---

## 4. Gate de Produção (Pendente de Aprovação)

- [x] `npm run build` sem erros (`77.97 kB`)
- [x] `npm test` (5/5 Vitest)
- [x] `dotnet test` (6/6 xUnit)
- [x] `python3 -m unittest` (4/4 Python TUTK)
- [x] `npm run test:e2e` (4/4 Playwright Desktop + iPhone Pro Max + CLS = 0.000)
- [ ] Aprovação do usuário para deploy em produção (VM ARM64 + Cloud Run + Firebase Hosting)


---

# 17 — Evolução Argos v4: PRDs por Fluxo, TDD em Fatias Verticais, Hub Multi-Câmeras & Verificação Completa (73/73)

Esta seção consolida toda a evolução **v4 (Argos — *"Sua casa sob olhar atento."*)**, planejada via `/grill-with-docs` em **7 PRDs independentes** (`docs/prds/00-ROADMAP-E-ARQUITETURA-DE-FLUXOS.md` e `PRD-01` a `PRD-07`) e implementada com **TDD rigoroso em fatias verticais (Red → Green)** sobre **7 seams públicos** (`docs/prds/01-CENARIOS-DE-TESTE-TDD.md`).

---

## 1. Estratégia Arquitetural: Local-First com Ports & Adapters → Cloud Real

Para validar 100% da interface, fluxos e performance offline sem retrabalho na migração para produção, cada integração externa foi isolada atrás de uma porta explícita:

| Fronteira (Port) | Implementação Local / Testes (PRDs 01–06) | Implementação Cloud Real (PRD-07) |
| --- | --- | --- |
| **Angular `AUTH_PROVIDER`** | `LocalDevAuthProvider` | Firebase Authentication (Google ativo + Apple sob feature-flag `authAppleEnabled`) |
| **`.NET 9` `IFamilyAuthVerifier`** | `LocalBearerAuthVerifier` | `FirebaseJwtAuthVerifier` (JWT RS256 JWKS + `exp`/`iss`/`aud` + allowlist + fail-closed em `Production`) |
| **`.NET 9` `IMotoCamStore`** | `InMemoryMotoCamStore` | Cloud Firestore Native (`cameras`, `events`, `presets`, `push_subscriptions`, `family_members`, `preferences`) |
| **`.NET 9` `IMediaAssetStore`** | `LocalDiskMediaAssetStore` | `GcsMediaAssetStore` (`events/{cameraId}/{eventId}.jpg` + bucket GCS com lifecycle 30 dias via Terraform) |
| **`.NET 9` `IWebPushDispatcher`** | `LoggingWebPushDispatcher` | Web Push VAPID rico (`image` + deep-link `/history/{eventId}` tratado em `sw-push-handler.ts`) |
| **`.NET 9` `ICredentialProtector`** | `AesGcmCredentialProtector` | Mesmo adaptador (AES-256-GCM com chave mestre no GCP Secret Manager) |
| **Python Bridge** | `camera_hub.py` (`go2rtc` REST + `TUTK_PLUGIN_ENABLED=false`) + `media_pipeline.py` | Mesmo código na VM ARM64 (núcleo 100% open-source; `.so` TUTK apenas como plugin opcional) |

---

## 2. Resumo das 7 Etapas Entregues (PRDs 01 a 07)

1. **PRD-01 — Design System Claro (Argos) & Roteamento:** Tema Light padrão (`#F3F4F6`, `#111827`, `#1D4ED8`, `Plus Jakarta Sans` + `Inter`), Dark Mode como reserva, novos componentes (`McAppIconComponent`, `McSocialLoginButtonComponent`, `McCameraPillComponent`) + Storybook, e roteamento Angular 21 Zoneless.
2. **PRD-02 — Chegada (`00`) & Acesso Familiar (`06` / `06B`):** Telas centradas sem cards aninhados, `authGuard` / `guestOnlyGuard`, `IFamilyAuthVerifier` retornando `401` / `403 family_access_denied` / `200` e preservando `/api/v1/alexa/stream`.
3. **PRD-03 — Ao Vivo Zero-Lag, Controles A (`01`/`03`), Áudio Real & Tela Cheia (`05`):** `McVideoStageComponent` com WebRTC prioritário + fallback MSE automático em `2.5s`, bootstrap desacoplado via cache local, `media_pipeline.py` (demuxer de áudio TUTK `0x8A/0x8B/0x8C/0x88`, `H264KeyframeGate` SPS+PPS+IDR, `BoundedFrameQueue`) e suíte `e2e/media-performance.spec.ts` (`TTFF < 1500ms`, `Reload < 1000ms`, `Drops < 5%`, `Live-Edge < 350ms`). *(Modo `02 · Grade` documentado como backlog v4.1.)*
4. **PRD-04 — Hub Multi-Câmeras & Onboarding Zero-Código (`07`/`07A`/`07B`):** Wizard humano em 2 passos sem siglas técnicas (*Onde ela fica?* + chips rápidos + *Senha*), `CameraHubService`, barra de `Camera Pill` em `/live`, cifragem AES-256-GCM e provisionamento dinâmico `go2rtc` com presets de marcas (`tapo`, `intelbras`, `hikvision`, `dahua`, `reolink`).
5. **PRD-05 — Histórico (`04`), Detalhe do Alerta de Pet (`09`) & Exportação Nativa:** Nomenclatura compacta idêntica em Python e TypeScript (`Camera_apto_203_Pet_2026-12-26_17-04.jpg`), `DeviceMediaExportService` (Web Share API no iOS, `showSaveFilePicker` no Desktop, fallback download) e visualizador `/history/:eventId` com 3 pílulas flutuantes (*Salvar foto*, *Salvar vídeo*, *Enviar*).
6. **PRD-06 — Configuração Geral & Família (`08`):** Listas agrupadas Apple HIG (*Conta e família*, *Minhas câmeras* com *Gira 360°* / *Fixa* e `<dialog>` de confirmação de remoção, *Fotos e vídeos* com *Guarda direto neste aparelho*, botão *Sair*) + endpoints `/api/v1/family/**` (guarda `admin`, bloqueio de auto-remoção `400`) e `/api/v1/preferences`.
7. **PRD-07 — Adapters Cloud Real & Infraestrutura:** `FirebaseJwtAuthVerifier` (RS256 JWKS + fail-closed em produção), `GcsMediaAssetStore`, `sw-push-handler.ts` e `infra/terraform/argos-v4-storage.tf` (bucket GCS com lifecycle 30 dias + Secret Manager).

---

## 3. Evidência Final de Qualidade (73/73 Testes Verdes)

- **Build Produção:** `npm run build` (`88.62 kB` transfer) — **PASS**
- **Design System (`Vitest`):** **6/6 PASS**
- **Frontend Angular 21 (`Vitest`):** **18/18 PASS**
- **Backend `.NET 9` (`xUnit`):** **19/19 PASS**
- **Bridge Python (`unittest`):** **13/13 PASS**
- **Alexa Smart Home Skill (`node --test`):** **3/3 PASS**
- **Playwright E2E + CLS (`0.000`) + Performance (`1440×900` e `430×932`):** **14/14 PASS**


---

# 18 — Arquitetura de CI/CD com GitHub Actions & OIDC (Zero Chaves Estáticas)

A automação de qualidade e publicação do **Argos v4** está estruturada em dois workflows desacoplados em `.github/workflows/`, detalhados em `docs/17-cicd-github-actions-arquitetura.md`:

1. **CI (`.github/workflows/ci.yml`):** dispara em todo `pull_request` e `push` em `main`, rodando em paralelo `test-frontend` (Build + Design System + Angular Vitest), `test-dotnet` (.NET 9 xUnit), `test-python` (Bridge/Hub/Media unittest), `test-alexa` (Node test runner) e `test-e2e-performance` (Playwright em Desktop `1440×900` e iPhone 15 Pro Max `430×932`, validando `CLS <= 0.001` e budgets de TTFF/Reload).
2. **CD (`.github/workflows/cd-production.yml`):** dispara automaticamente somente após `CI` concluir verde em `main` (ou manualmente via `workflow_dispatch` escolhendo `all`, `web`, `api` ou `bridge`).
   - **Segurança sem chaves JSON:** usa **GCP Workload Identity Federation (OIDC)** com `id-token: write` e Service Account dedicada (`argos-github-deployer@motocam-studio-203.iam.gserviceaccount.com`), exigindo apenas 3 `Repository Variables` no GitHub (zero secrets estáticos).
   - **Deploy seletivo & seguro:** `plan-deploy` analisa o `git diff` para publicar apenas as camadas alteradas (VM ARM64 via IAP tunnel, Cloud Run com imagem tagueada `:${GITHUB_SHA}`, Firebase Hosting gerando `config.json` efêmero via Secret Manager) sob lock de concorrência (`cd-production`) e `environment: production`.
   - **Smoke test automático:** o job `verify-production` valida `/health` (`HTTP 200`), `/api/v1/auth/me` sem token (`HTTP 401` fail-closed) e `<title>Argos` no Hosting, publicando o resumo no `GITHUB_STEP_SUMMARY`.
   - **FinOps:** 100% dentro do Free Tier (GitHub Actions, Cloud Build 120 min/dia e Artifact Registry cleanup policy de 2 imagens).

3. **Ambiente Dev (`develop`) antes de `main` (`.github/workflows/cd-dev.yml` + `infra/terraform/argos-v4-dev.tf`):**
   - Toda feature passa primeiro por PR → `develop` (rodando os 73 testes do CI) e sobe automaticamente para o **Cloud Run `motocam-api-dev`** (`min=0`, `max=1`, `ASPNETCORE_ENVIRONMENT=Staging`, tag `:dev-${GITHUB_SHA}`) + **Firebase Hosting Preview Channel `dev`** (`motocam-studio-203--dev-*.web.app`, `--expires 30d`), com custo **$0/mês** e sem precisar de uma 2ª VM ARM64.
   - Somente após validação real em Dev, abre-se PR `develop → main` para promover para produção (`cd-production.yml`).


---

# 19 — Roteamento Ponta a Ponta no Argos v4 & Ambientes Dev/Prod Provisionados

## 1. Como o Roteamento Funciona nas 3 Camadas

1. **Camada 1 — Roteamento SPA no Angular 21 + Firebase Hosting:**
   - **Rotas protegidas por Guards:** `/` (`00 · Chegada` com `guestOnlyGuard` → redireciona logados para `/live`), `/login` (`06`/`06B`), e `/live`, `/cameras/add`, `/history`, `/history/:eventId`, `/settings` protegidas por `authGuard` (redireciona anônimos/recusados para `/login`).
   - **Separação de Layout (`routeChrome`):** telas de foco (`00`, `06`, `06B`, `07/07A/07B`, `09`) rodam em modo `public` (sem barra de navegação, zero cards aninhados); telas principais (`01/03`, `04`, `08`) rodam em modo `app` com barra flutuante sincronizada com `Router.events` (`NavigationEnd`).
   - **Rewrite no Firebase Hosting (`firebase.json`):** `** → /index.html` garante que deep-links (ex.: clique em notificação Web Push abrindo `/history/evt_pet_42`) nunca retornem `404` no servidor estático.
2. **Camada 2 — Roteamento de API & Ambientes no Cloud Run (`.NET 9`):**
   - **Isolamento via `config.json` em runtime:** o PWA de Dev (`https://motocam-studio-203--dev-j06m48po.web.app`) aponta para `https://motocam-api-dev-g7nz2iwuaa-uc.a.run.app` (`ASPNETCORE_ENVIRONMENT=Staging`, `ALLOWED_ORIGINS` fechado para o domínio Dev); o PWA de Produção (`https://motocam-studio-203.web.app`) aponta para `https://motocam-api-g7nz2iwuaa-uc.a.run.app`.
   - **Revisões Imutáveis & Traffic Splitting:** cada deploy cria uma revisão nova (`motocam-api-00007-6r7` em Prod, `motocam-api-dev-00003-k5q` em Dev) e só roteia 100% do tráfego após startup saudável — permitindo rollback em segundos.
   - **Service Account Dedicada:** ambos os serviços usam `motocam-api-sa@motocam-studio-203.iam.gserviceaccount.com` (princípio do menor privilégio para leitura do Secret Manager).
   - **Filtro Central (`/api/v1/**`):** valida `Authorization: Bearer` via `IFamilyAuthVerifier` (`401`/`403`/`200`), liberando apenas `/health` (probe), `/internal/webhooks/ai-event` (`X-Bridge-Secret`) e `/api/v1/alexa/stream` (`X-Alexa-Skill-Secret`).
3. **Camada 3 — Roteamento de Mídia & Rede (WebRTC → MSE + Caddy + IAP):**
   - `McVideoStageComponent` tenta **WebRTC (UDP)** primeiro e faz fallback automático para **WSS/MSE (TCP 443)** após `2.5s` se o ICE não completar.
   - Na VM ARM64 (`104-155-164-177.nip.io`), o **Caddy** termina TLS 1.3 e roteia `/api/ws*` e `/api/webrtc*` para o `go2rtc` (`:1984`) e `/api/*` para o bridge Python (`:8000`).
   - O deploy da VM via GitHub Actions roteia SSH/SCP pelo **Google Cloud IAP (`--tunnel-through-iap`)**, sem porta 22 aberta na internet.


---

# 20 — Integração Alexa Sem AWS Lambda (Scrypted, Home Assistant + go2rtc & Monocle Gateway)

Documentado em `docs/18-alexa-bridge-sem-lambda.md` e `infra/alexa-monocle/docker-compose.yml`:
- **Por que usar um Bridge com Skill pronta na Alexa (Opção 2):** elimina a necessidade de configurar/manter AWS Lambda e Account Linking OAuth para uso próprio.
- **Fan-out sem sobrecarga via `go2rtc`:** o `go2rtc` do Argos mantém 1 única sessão com a câmera e retransmite simultaneamente WebRTC/MSE para o **Argos PWA** e **RTSP (`rtsp://127.0.0.1:8554/mdy2500`)** para o bridge da Alexa.
- **Opções suportadas:**
  1. **Scrypted** *(já ativo em `infra/homekit/`)* ou **Home Assistant + go2rtc + Nabu Casa** — unifica HomeKit + Alexa no mesmo bridge.
  2. **Monocle + Monocle Gateway** (`infra/alexa-monocle/docker-compose.yml`) — 100% gratuito, roda em Docker na LAN e ativa a Skill oficial **Monocle** na Alexa em minutos.

- **Release PR Automático (`develop → main`):** ao concluir o deploy de Dev verde, o job `open-release-pr` em `cd-dev.yml` cria ou atualiza automaticamente um Pull Request `develop → main` com os links do ambiente Dev; o merge desse PR dispara o deploy automático em produção (`cd-production.yml`).
