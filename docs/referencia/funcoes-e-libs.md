# Referência Profunda: Funções, Módulos & Bibliotecas — Argos v4

Mapa técnico detalhado de **todas as bibliotecas**, **módulos**, **portas/adaptadores** e **funções críticas** que compõem o Argos v4, explicando **por que** cada escolha foi feita e **como** ela funciona internamente.

---

## 1. Diagrama de Camadas, Portas & Bibliotecas

```mermaid
flowchart TB
    subgraph FE["Frontend PWA — Angular 21 Zoneless + CSS Moderno"]
        DS["libs/design-system\n• McVideoStageComponent (WebRTC → MSE)\n• McAppIcon / McSocialLoginButton / McCameraPill\n• McThemeService (Light padrão)"]
        APP["apps/web-angular\n• AuthService + authGuard + guestOnlyGuard\n• CameraHubService (Multi-câmera)\n• DeviceMediaExportService (Web Share / File Picker)\n• PushNotificationService + sw.js (VAPID)"]
    end

    subgraph API["Backend Público — .NET 9 Minimal API (Cloud Run)"]
        AUTH["Auth Ports\n• IFamilyAuthVerifier\n• FirebaseJwtAuthVerifier (RS256 JWKS)\n• LocalBearerAuthVerifier"]
        SEC["Security\n• AesGcmCredentialProtector (AES-256-GCM)\n• FixedTimeEquals (HMAC/Secrets)"]
        STORE["Persistence & Media\n• IMotoCamStore (InMemory / Firestore)\n• IMediaAssetStore (Local / GCS 30d)\n• IWebPushDispatcher"]
    end

    subgraph BRIDGE["Borda ARM64 — Python 3.12 + go2rtc + FFmpeg"]
        PIPE["media_pipeline.py\n• resolve_tutk_audio_codec()\n• H264KeyframeGate (SPS+PPS+IDR)\n• BoundedFrameQueue"]
        HUB["camera_hub.py\n• Go2RtcProvisioner\n• build_brand_stream_uri()\n• is_tutk_plugin_enabled()"]
        NAME["media_naming.py\n• slugify_camera_name()\n• format_media_filename()"]
        TUTK["tutk_client.py (Plugin Opcional)\n• ctypes → libIOTCAPIs.so / libAVAPIs.so"]
    end

    subgraph AI["Inteligência & Smart Home"]
        REK["Amazon Rekognition\n(DetectLabels: Person / Pet)"]
        BED["Amazon Bedrock\n(Converse API → Auto-Docs CI)"]
        SCR["Scrypted / Monocle\n(Apple HomeKit + Amazon Alexa)"]
    end

    APP --> API
    DS --> APP
    API --> BRIDGE
    BRIDGE --> REK
    BRIDGE --> SCR
    BED -.->|"Atualização contínua"| FE
```

---

## 2. Frontend & Design System (`Angular 21` + `CSS Moderno Nativo`)

### Bibliotecas Utilizadas
| Biblioteca | Versão | Papel no Projeto | Por que foi escolhida |
| --- | --- | --- | --- |
| `@angular/core` (Zoneless + Signals) | `21.x` | Framework reativo sem `zone.js` | Menor bundle (`92 kB` transfer), detecção granular em atualizações de telemetria/vídeo |
| `@angular/router` | `21.x` | Roteamento SPA (`/`, `/login`, `/live`, `/cameras/add`, `/history/:eventId`, `/settings`) | Guards declarativos (`authGuard`, `guestOnlyGuard`) e deep-links via Web Push |
| `CSS Moderno Nativo` (Zero Tailwind) | Plataforma Web | `@layer tokens, base, components`, `oklch()`, `color-mix()`, `<dialog>`, `[popover]` | Zero dependência de build CSS, fidelidade 1:1 com Figma Light Mode |
| `Storybook` | `11.x` | Catálogo isolado de `libs/design-system` | Desenvolvimento e validação visual de componentes isolados |
| `Vitest` + `jsdom` | `4.x` | Testes unitários rápidos (25 testes em ~1s) | Integração nativa no Angular 21 CLI |
| `Playwright` | `1.66+` | E2E + CLS (`0.000`) + Performance (TTFF/Reload) em `1440×900` e `430×932` | Prova real de layout shift sob Slow 4G com cache desabilitado |

### Funções e Serviços Críticos
- **`McVideoStageComponent.connectStream(url)`** (`libs/design-system`): tenta **WebRTC (`RTCPeerConnection` + signaling `go2rtc`)** primeiro; se o ICE não fechar em `2500ms`, desmonta a peer connection e cai automaticamente para **MSE (`ManagedMediaSource` no iOS Safari / `MediaSource` no Desktop)** com `chaseLiveEdge` (`< 160ms`).
- **`DeviceMediaExportService.exportMedia(req)`** (`apps/web-angular/src/app/media/`): estratégia híbrida por plataforma — usa **`navigator.share({ files })`** no iOS (salvando direto na Fototeca), **`window.showSaveFilePicker()`** no Desktop e fallback `<a download>` com nomenclatura compacta (`Camera_apto_203_Foto_2026-12-27_00-35.jpg`).
- **`PushNotificationService.enableNotifications()` + `public/sw.js`**: detecta modo `standalone` no iPhone (iOS 16.4+), solicita permissão em gesto do usuário, assina `PushManager` com chave VAPID ECDSA P-256 de `/api/v1/push/vapid-public-key`, salva a subscription na API e trata `push` + `notificationclick` (deep-link + `setAppBadge`).
- **`formatMediaFilename()` / `slugifyCameraName()`**: função determinística com paridade 100% entre TypeScript e Python (normalização Unicode NFD, remoção de acentos/caracteres inválidos de filesystem, limite de 32 caracteres no slug).

---

## 3. Backend Público (`.NET 9` Minimal API no Cloud Run)

### Bibliotecas e APIs Utilizadas
- **ASP.NET Core `.NET 9` Minimal API:** cold start baixo, `EndpointFilter` centralizado para `/api/v1/**`, `Results.File(..., enableRangeProcessing: true)` para seek em MP4.
- **`System.Security.Cryptography` (`AesGcm`, `RSA`, `SHA256`, `CryptographicOperations.FixedTimeEquals`):** criptografia autenticada sem dependências externas pesadas e comparação em tempo constante contra timing attacks.
- **`xUnit` + `Microsoft.AspNetCore.Mvc.Testing` (`WebApplicationFactory<Program>`):** 19 testes de contrato integrados testando o pipeline HTTP real.

### Funções e Portas Críticas
- **`IFamilyAuthVerifier` (`FirebaseJwtAuthVerifier` & `LocalBearerAuthVerifier`):** valida assinatura **JWT RS256**, `exp`, `iss`, `aud` e consulta allowlist familiar (`401` inválido/ausente, `403 family_access_denied` fora da família, `200` autorizado). Em `Production`, `AUTH_DEV_BYPASS` é forçado como `false` (fail-closed).
- **`AesGcmCredentialProtector.Encrypt/Decrypt`:** deriva chave 256-bit via SHA-256 do segredo mestre, gera nonce aleatório de 12 bytes por operação, concatena `nonce (12B) + tag (16B) + ciphertext` em Base64 e rejeita qualquer payload adulterado com `CryptographicException`.
- **`IMediaAssetStore` (`LocalDiskMediaAssetStore` & `GcsMediaAssetStore`):** padroniza caminhos imutáveis `events/{cameraId}/{eventId}.jpg` compatíveis com regra de **Lifecycle de 30 dias** no bucket GCS (`infra/terraform/argos-v4-storage.tf`).

---

## 4. Bridge de Borda & Mídia (`Python 3.12` + `FFmpeg` + `go2rtc`)

### Bibliotecas Utilizadas
- **`ctypes` (stdlib Python):** carrega dinamicamente `libTUTKGlobalAPIs.so`, `libIOTCAPIs.so` e `libAVAPIs.so` (binários Android ARM64 Bionic rodando sobre `termux/termux-docker:aarch64`).
- **`FFmpeg` (`-c:v copy`):** empacotamento H.264 Annex-B → RTSP/TCP com **zero re-encode** (< 3% CPU em 1 vCPU ARM64).
- **`go2rtc`:** servidor open-source de fan-out de mídia (converte 1 único feed RTSP em WebRTC, WSS/MSE, RTSP e RTSPS simultaneamente para PWA, Scrypted HomeKit e Alexa).
- **`boto3` (AWS SDK):** integração multi-cloud com **Amazon Rekognition** (detecção de pessoas/pets) e **Amazon Bedrock** (atualização automatizada da documentação).

### Funções Críticas
- **`resolve_tutk_audio_codec(codec_id)`** (`media_pipeline.py`): mapeia codecs proprietários TUTK (`0x8A` G.711u, `0x8B` G.711a, `0x8C` PCM, `0x88` AAC) para argumentos FFmpeg.
- **`H264KeyframeGate.push(nalu)`** (`media_pipeline.py`): descarta P-frames iniciais até receber `SPS (7) + PPS (8) + IDR (5)`, evitando falhas `non-existing PPS 0 referenced` no FFmpeg.
- **`BoundedFrameQueue.put_nowait(item)`** (`media_pipeline.py`): fila circular que descarta o frame mais antigo sob backpressure sem jamais travar a thread de leitura `avRecvFrameData2`.
- **`Go2RtcProvisioner` & `build_brand_stream_uri()`** (`camera_hub.py`): provisiona dinamicamente câmeras `tapo`, `intelbras`, `hikvision`, `dahua`, `reolink` via API REST do `go2rtc`, mascarando senhas (`mask_uri_secret`) e isolando o plugin TUTK atrás de `TUTK_PLUGIN_ENABLED=true|false`.
