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

## 6. Novos Contratos da API `.NET 9` — Argos v4 (`/api/v1`)

Todos os endpoints abaixo exigem `Authorization: Bearer <token>` validado por `IFamilyAuthVerifier` (retornando `401` sem token/inválido e `403 { "code": "family_access_denied" }` para e-mail fora da allowlist familiar), com exceção de `/api/v1/alexa/stream` (`X-Alexa-Skill-Secret`) e `/internal/webhooks/ai-event` (`X-Bridge-Secret`).

| Método & Rota | Papel | Resposta Principal |
| --- | --- | --- |
| `GET /api/v1/auth/me` | Sessão familiar ativa e feature-flag Apple | `{ email, name, provider, role, authAppleEnabled }` |
| `GET /api/v1/cameras` | Lista câmeras do Hub (sem expor senhas) | `{ items: CameraDto[] }` |
| `POST /api/v1/cameras/discover` | Descoberta LAN (ONVIF / marcas conhecidas) | `{ items: DiscoveredCameraDto[] }` |
| `POST /api/v1/cameras/validate` | Valida credenciais/stream antes de salvar | `{ ok, hasAudio, capabilities, errorMessage? }` |
| `POST /api/v1/cameras` | Cadastra câmera cifrando segredo em AES-256-GCM | `201 Created` (`CameraDto`) |
| `PATCH /api/v1/cameras/{id}` | Renomeia câmera | `200 OK` (`CameraDto`) |
| `DELETE /api/v1/cameras/{id}` | Remove câmera do Hub | `200 OK` (`{ ok: true }`) |
| `GET /api/v1/events/{eventId}` | Detalhe do alerta de pet/pessoa (tela `09`) | `200 OK` (`AiEventDto`) ou `404` |
| `GET /api/v1/family` | Lista membros autorizados da família | `{ items: FamilyMemberDto[] }` |
| `POST /api/v1/family` | Adiciona membro (restrito a `role == "admin"`) | `201 Created` ou `403 admin_required` |
| `DELETE /api/v1/family/{email}` | Remove membro (`admin`, bloqueia auto-remoção com `400`) | `200 OK` ou `400` |
| `GET /api/v1/preferences` | Lê preferências de avisos e salvamento local | `UserPreferencesDto` |
| `PATCH /api/v1/preferences` | Atualiza `alertPets`, `alertPeople`, `showPetPhotoInPush`, `autoSaveToDevice` | `UserPreferencesDto` |
