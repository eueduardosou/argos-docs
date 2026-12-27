# Argos (ex-MotoCam Studio) — Verification Report (`verify.md`)

> **Ambiente:** 100% Local + Adapters Cloud Testados (nenhuma alteração enviada para produção GCP/Firebase sem aprovação explícita).  
> **Data:** 2026-12-26  
> **Status Geral:** **VERIFIED — 73/73 testes automatizados passando · Modo Claro Argos padrão (`#F3F4F6`) · CLS = 0.000 (Desktop `1440×900` e iPhone 15 Pro Max `430×932`) · Budgets de Mídia (`TTFF < 1500ms`, `Reload < 1000ms`) validados**

---

## 1. Resumo Executivo da Verificação (Argos v4 — PRDs 01 a 07)

| Camada | Runner | Comando | Resultado |
| --- | --- | --- | --- |
| **Build (Design System + Angular 21)** | Angular CLI | `npm run build` | **PASS** (`88.62 kB` transfer) |
| **Unit Tests — Design System (`libs/design-system`)** | Vitest 4 + jsdom | `npx ng test design-system --watch=false` | **6/6 PASS** |
| **Unit Tests — Frontend Angular (`apps/web-angular`)** | Vitest 4 + jsdom | `npm test` | **18/18 PASS** |
| **Unit Tests — Backend `.NET 9`** | xUnit (`WebApplicationFactory`) | `dotnet test services/api-dotnet.Tests/MotoCam.Api.Tests.csproj --no-restore` | **19/19 PASS** |
| **Unit Tests — Bridge Python + Hub + Mídia** | `unittest` | `python3 -m unittest discover -s services/tutk-bridge-python/tests -v` | **13/13 PASS** |
| **Unit Tests — Alexa Smart Home Skill** | Node Test Runner | `node --test alexa-skill/test/handler.test.mjs` | **3/3 PASS** |
| **E2E + CLS + Media Performance (`1440×900` & `430×932`)** | Playwright (`chrome`, Slow 4G, cache off) | `npm run test:e2e` | **14/14 PASS (CLS = 0.000)** |

**Total Verificado:** **73 / 73 testes automatizados verdes (0 falhas, 0 skips)**.

---

## 2. Cobertura por PRD (TDD Red → Green em Fatias Verticais)

- **PRD-01 — Design System Claro (Argos) & Roteamento:**
  - Tema padrão invertido para Light Mode (`#F3F4F6`, `#111827`, `#1D4ED8`, `Plus Jakarta Sans` + `Inter`, effect styles Figma), Dark Mode preservado em `[data-theme="dark"]`.
  - Novos componentes + stories: `McAppIconComponent` (`88/72/40px`), `McSocialLoginButtonComponent` (Google 4 cores / Apple preto), `McCameraPillComponent` (`active/inactive/add`).
  - Roteamento Angular 21 (`/`, `/login`, `/live`, `/cameras/add`, `/history`, `/history/:eventId`, `/settings`).
- **PRD-02 — Chegada (`00`) & Acesso Familiar (`06` / `06B`):**
  - Telas `00 · Chegada`, `06 · Login` e `06B · Acesso recusado` sem cards aninhados; `authGuard` / `guestOnlyGuard`.
  - Porta `IFamilyAuthVerifier` + `LocalBearerAuthVerifier` + `GET /api/v1/auth/me` (`401`/`403`/`200`) preservando `/api/v1/alexa/stream`.
- **PRD-03 — Ao Vivo Zero-Lag, Controles A (`01`/`03`), Áudio Real & Tela Cheia (`05`):**
  - `McVideoStageComponent` com WebRTC prioritário (`RTCPeerConnection`) + fallback automático MSE após `2500ms`.
  - Bootstrap desacoplado (`getCachedStreamUrl()` antes de `getStatus()`).
  - `media_pipeline.py`: mapeamento de codecs de áudio TUTK (`0x8A`/`0x8B`/`0x8C`/`0x88`), `H264KeyframeGate` (SPS+PPS+IDR) e `BoundedFrameQueue`.
  - `e2e/media-performance.spec.ts`: `TTFF < 1500ms`, `Reload < 1000ms`, `Dropped Frames < 5%`, `Live-Edge < 350ms` em Desktop e iPhone 15 Pro Max.
- **PRD-04 — Hub Multi-Câmeras & Onboarding Zero-Código (`07`/`07A`/`07B`):**
  - `camera_hub.py`: `Go2RtcProvisioner`, presets de marcas (`tapo`, `intelbras`, `hikvision`, `dahua`, `reolink`), mascaramento de senha e `TUTK_PLUGIN_ENABLED=false` (100% open-source).
  - `.NET 9`: `AesGcmCredentialProtector` (AES-256-GCM com nonce único) + CRUD `/api/v1/cameras/**` sem vazar senhas.
  - Angular: `CameraHubService`, `AddCameraPageComponent` (`07 → 07A → 07B`) e barra de `Camera Pill` em `/live`.
- **PRD-05 — Histórico (`04`), Detalhe do Alerta de Pet (`09`) & Exportação Nativa:**
  - Paridade 100% Python + TypeScript para nomenclatura compacta (`Camera_apto_203_Pet_2026-12-26_17-04.jpg`).
  - `DeviceMediaExportService` (Web Share API iOS → `showSaveFilePicker` Desktop → `<a download>`).
  - `PetAlertDetailPageComponent` (`/history/:eventId`), `IMediaAssetStore`, `IWebPushDispatcher` e `GET /api/v1/events/{id}`.
- **PRD-06 — Configuração Geral & Família (`08`):**
  - `.NET 9`: `/api/v1/family/**` (guarda `admin` + bloqueio de auto-remoção `400`) e `/api/v1/preferences`.
  - Angular: listas agrupadas Apple HIG (*Conta e família*, *Minhas câmeras* com *Gira 360°* / *Fixa* + confirmação `<dialog>`, *Fotos e vídeos* com *Guarda direto neste aparelho*, botão *Sair*).
- **PRD-07 — Adapters Cloud Real & Infra:**
  - `FirebaseJwtAuthVerifier` (RS256 JWKS + `exp`/`iss`/`aud` + allowlist) e fail-closed em `Production` (ignora `AUTH_DEV_BYPASS=true`).
  - `GcsMediaAssetStore` (`events/{cameraId}/{eventId}.jpg`) + `infra/terraform/argos-v4-storage.tf` (bucket lifecycle 30 dias + Secret Manager).
  - `sw-push-handler.ts`: handler de Web Push rico com `image` e deep-link `/history/{eventId}`.

---

## 3. Gate de Produção (PUBLICADO & VERIFICADO)

- [x] `npm run build` (`88.62 kB`)
- [x] `ng test design-system` (6/6) + `npm test` (18/18)
- [x] `dotnet test` (19/19)
- [x] `python3 -m unittest` (13/13)
- [x] `node --test alexa-skill` (3/3)
- [x] `npm run test:e2e` (14/14 Desktop + iPhone 15 Pro Max + CLS = 0.000 + Performance)
- [x] Deploy em produção aprovado e concluído:
  - **VM ARM64 (`motocam-bridge-arm64`):** `bridge`, `go2rtc`, `caddy` e `rtsps` recriados e ativos
  - **Cloud Run (`motocam-api`, revisão `motocam-api-00007-6r7`):** `/health` `HTTP 200` · `/api/v1/auth/me` sem token `HTTP 401` (fail-closed)
  - **Firebase Hosting:** `https://motocam-studio-203.web.app` servindo `<title>Argos — Sua casa sob olhar atento.</title>`
