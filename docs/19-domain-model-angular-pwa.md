---
title: 19 · Domain Model — Angular PWA (Fase 1 & 2)
description: Bounded contexts, entidades TypeScript, máquinas de estado PTZ/Presets e mapeamento da API Starlette para Angular Signals.
---

# Argos (MotoCam Studio) — Domain Model

> **Versão:** 1.0 (Fase 1 Core + Contratos Fase 2)  
> **Fonte de verdade visual:** Figma `MotoCam Studio — Security Hub v4` (`fileKey: 9vTkX4tzI4YGUvLq85iVKz`)  
> **Fonte de verdade de API:** [`bridge/server.py`](https://github.com/eueduardosou/motocam-studio) + [`bridge/dvr_ai_push.py`](https://github.com/eueduardosou/motocam-studio)  
> **Direção de produto:** Unificado sob identidade **Argos**, tema **Light** único (Dark apenas como reserva de tokens, sem seletor na UI).

---

## 1. Bounded Contexts

O sistema é dividido em **5 contextos delimitados** (4 ativos na Fase 1, 1 preparado por contrato para Fase 2):

| Contexto | Escopo Fase 1 | Escopo Fase 2 | Backend (`bridge/server.py`) |
|---|---|---|---|
| **1. Live Monitoring** | Streaming WebRTC/MSE/HLS, seleção de câmera, alternância `Única` / `Grade`, tela cheia (desktop & landscape), HUD com auto-fade | Multi-câmera dinâmica (ONVIF/RTSP) | `GET /api/status`, `go2rtc` (`:1984/api/ws`, `:1984/api/stream.m3u8`) |
| **2. Camera Control (PTZ & Actions)** | Controles A (`Falar`, `Tirar foto`, `Gravar`, `Posições`, `Sirene`), Som, Visão Noturna IR, Direcional PTZ (4 direções + `Auto` cruise + teclado), Popup Posições Salvas (4 slots com hold 2s) | Múltiplos perfis de câmera (fixa vs PTZ 360°) | `POST /api/ptz`, `/api/cruise`, `/api/siren`, `/api/audio`, `/api/talk`, `/api/settings`, `/api/snapshot.jpg`, `/api/recordings/clip` |
| **3. History & AI Alerts (DVR)** | Timeline de eventos de IA (`Tudo`, `Pets`, `Pessoas`), banner de alerta recente com snapshot, lista de gravações MP4, download/compartilhamento local, detalhe do alerta (`09`) | Paginação e bucket GCS assinado multi-câmera | `GET /api/events`, `POST /api/ai/analyze`, `GET /api/recordings`, `GET /api/recordings/{name}`, `DELETE /api/recordings/{name}`, `GET /api/snapshot.jpg` |
| **4. Device & App Settings** | Preferências de alertas IA (`alert_pets`, `alert_people`, `ai_enabled`), hardware (`quality`, `video_mode`, `environment`, `motion_sensitivity`), Web Push VAPID, salvar mídia local | Gestão de conta/família (allowlist Google/Apple) e CRUD de câmeras | `GET /api/status`, `POST /api/settings`, `GET /api/push/vapid-public-key`, `POST /api/push/subscribe`, `POST /api/push/test` |
| **5. Family Access & Onboarding** *(Fase 2)* | Interfaces/ports tipados + `NoopAuthAdapter` (bypass em dev/LAN) | `00 · Chegada`, `06/06B · Login Argos` (Google/Apple + allowlist), `07/07A/07B · Adicionar Câmera` (Wi-Fi/ONVIF/RTSP) | Futuro `AuthGuard` + `POST /api/cameras` |

---

## 2. Entidades e Value Objects (TypeScript — Fonte Única)

```ts
// --- Value Objects ---
export type CameraId = string; // Fase 1: 'mdy2500'
export type ViewLayoutMode = 'single' | 'grid';
export type ConnectionStatus = 'live' | 'connecting' | 'offline' | 'siren';
export type PtzDirection = 'idle' | 'up' | 'right' | 'down' | 'left' | 'auto';
export type PresetSlot = 1 | 2 | 3 | 4;
export type PresetSaveState = 'ready' | 'starting' | 'saving' | 'saved';
export type HistoryFilter = 'all' | 'pet' | 'person';
export type StreamTransport = 'mse' | 'webrtc' | 'hls';

// --- Entidades Core (Fase 1) ---
export interface CameraDevice {
  readonly id: CameraId;
  readonly name: string;             // ex: "Câmera apto 203" (vindo de status.nickname)
  readonly location: string;         // ex: "Sala"
  readonly capabilities: {
    readonly ptz: boolean;
    readonly audio: boolean;
    readonly talkback: boolean;
    readonly siren: boolean;
    readonly nightVision: boolean;
  };
  readonly status: ConnectionStatus;
  readonly firmware?: string;
  readonly storageFreeMb?: number;
  readonly streams: {
    readonly webrtcUrl: string;
    readonly rtspUrl: string;
    readonly hlsUrl: string;
    readonly wsMseUrl: string;       // derivado: ws(s)://<host>:1984/api/ws?src=mdy2500
  };
}

export interface CameraPreset {
  readonly slot: PresetSlot;
  readonly label: string;            // "Porta" | "Sala" | "Janela" | "Cantinho pet"
  readonly saveState: PresetSaveState;
  readonly holdProgress: number;     // 0..1 (duração total 2000ms)
}

export interface CameraHardwareSettings {
  readonly quality: 1 | 2 | 3 | 4;          // 1=1080p, 2=High, 3=Medium, 4=Low
  readonly videoMode: 0 | 1 | 2 | 3;        // 0=Normal, 1=Flip, 2=Mirror, 3=Flip+Mirror
  readonly environment: 0 | 1 | 2 | 3;      // 0=50Hz, 1=60Hz, 2=Outdoor, 3=Night
  readonly motionSensitivity: number;       // 0..100 (step 25)
  readonly nightMode: boolean;
  readonly audioEnabled: boolean;
  readonly aiEnabled: boolean;
  readonly alertPeople: boolean;
  readonly alertPets: boolean;
}

export interface DetectionEvent {
  readonly id: string;
  readonly cameraId: CameraId;
  readonly cameraName: string;
  readonly createdAt: string;        // ISO-8601 UTC
  readonly labels: readonly ('person' | 'pet' | string)[];
  readonly confidence: number;       // 0..1
  readonly summary: string;          // ex: "Cachorro detectado perto da janela (96%)."
  readonly clipName: string;
  readonly clipUrl: string;
  readonly snapshotUrl: string;
}

export interface RecordingClip {
  readonly name: string;
  readonly sizeBytes: number;
  readonly url: string;
  readonly createdAt?: string;
}

export interface AppPreferences {
  readonly saveMediaToDevice: boolean;
  readonly friendlyNaming: 'compact' | 'full';
  readonly instantVideo: boolean;
  readonly pushSubscribed: boolean;
}

// --- Contratos Fase 2 (Ports prontos, sem implementação de backend na Fase 1) ---
export interface FamilyUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly provider: 'google' | 'apple';
  readonly authorized: boolean;
}
```

---

## 3. Máquinas de Estado Determinísticas (Extraídas das 151 Interações do Figma)

### 3.1. Estado da Tela Ao Vivo (`LiveSessionState`)
Espelha diretamente a coleção de variáveis `MotoCam · Ao vivo` do Figma:

| Variável Figma | Signal Angular | Regra de Transição |
|---|---|---|
| `camera-nome` | `activeCameraId` / `activeCamera()` | Selecionar câmera em `Única` ou `Grade` atualiza `activeCameraId`; ao redimensionar viewport (mobile ↔ desktop), a seleção DEVE permanecer intacta. |
| `visibilidade-controles` (`66` / `100`) | `hudVisible: Signal<boolean>` (`opacity: 0.66` em repouso, `1.0` em foco/interação) | Toque no vídeo alterna visibilidade dos controles HUD (`HUD Top` + `HUD Bottom`). |
| `direcao` (`true`/`false`) | `controlsOpen: Signal<boolean>` | Botão **Engrenagem** (`Ajustes da câmera`) no `HUD Top` alterna entre `01 · Dispositivos` (lista de câmeras) e `03 · Controles A` (barra compacta + PTZ). Em `Grade`, clicar na engrenagem de um card abre `03 · Controles A` focado naquela câmera. |
| `posicoes` (`false`/`true`) | `positionsOpen: Signal<boolean>` | Botão **Posições** na barra de ações abre/fecha o `Popup · Posições salvas` (com 4 slots: `Porta`, `Sala`, `Janela`, `Cantinho pet`). |
| `gravando` / `pronto` | `recordingState: Signal<'idle' \| 'recording' \| 'saving'>` | Clicar em **Gravar** inicia `POST /api/recordings/clip?duration_sec=12` e ativa indicador `Gravação · pulso vermelho` (`opacity` 1 → 0.28 → 1 em `2s infinite`). |
| `Som` | `audioEnabled: Signal<boolean>` | Toggle otimista + `POST /api/audio { enabled }` + `video.muted = !enabled`. |
| `Visão noturna · IR` | `nightMode: Signal<boolean>` | Toggle otimista + `POST /api/settings { night_mode, night_level: 1 }`. |
| `Sirene` | `sirenActive: Signal<boolean>` | Toggle com confirmação visual de perigo (`status/danger`) + `POST /api/siren { enable }`. |
| `Falar` | `talkbackActive: Signal<boolean>` | Press-and-hold (ou toggle acessível) + `POST /api/talk { active }`. |
| `Tela cheia` | Rota `/live/fullscreen` + Fullscreen API | Toque na imagem ou tecla `Escape` retorna exatamente à view anterior (`Única`, `Grade` ou `Controles A`). |

### 3.2. Máquina de Estados do Direcional PTZ (`13:130`)
Estados: `idle` (`Repouso`) | `up` (`Cima`) | `right` (`Direita`) | `down` (`Baixo`) | `left` (`Esquerda`) | `auto` (`Auto`).

1. **Ponteiro (Touch/Mouse):**
   - `pointerdown` em direção → estado = direção; chama `POST /api/ptz { action, speed: 8 }`.
   - `pointerup` / `pointercancel` → se duração < `450ms`, aguarda restante até `450ms` (nudge mínimo de hardware MDY2500), depois envia `POST /api/ptz { action: 'stop', speed: 8 }` e retorna para `idle`.
2. **Teclado (Acessibilidade — presente no Figma `ON_KEY_DOWN`):**
   - `ArrowUp` → `up`, `ArrowRight` → `right`, `ArrowDown` → `down`, `ArrowLeft` → `left`, `KeyA` / `Enter` no centro → `auto`.
   - `keyup` → `stop` → `idle`.
3. **Auto (Cruise):**
   - Clique em `Auto` alterna `cruiseActive` → `POST /api/cruise { start: boolean, horizontal: true }`. Enquanto ativo, o centro permanece destacado em `accent/soft` + `accent/text`.

### 3.3. Máquina de Estados de Posição Salva (`13:209` — Hold 2000ms)
Estados: `ready` (`Pronta`) → `starting` (`Iniciando`) → `saving` (`Salvando`) → `saved` (`Salva`) → `ready`.

1. **Tap rápido (< 350ms):** Vai imediatamente para a posição salva via `POST /api/ptz { action: 'goto_preset', point: slot }`.
2. **Hold contínuo (0 → 2000ms):**
   - `0ms–250ms`: `starting` (inicia preenchimento progressivo).
   - `250ms–2000ms`: `saving` (barra/anel de progresso preenche linearmente de 0% a 100%).
   - Se soltar antes de `2000ms`: **cancela** sem salvar e volta a `ready` (conforme spec `Testar os protótipos`, item 3).
   - Ao completar `2000ms`: chama `POST /api/ptz { action: 'set_preset', point: slot }`, transita para `saved` (feedback visual + `aria-live="polite"` "Posição salva") por `1500ms`, depois retorna para `ready`.

---

## 4. Mapeamento Exato API Backend (`bridge/server.py`) → Services Angular

| Service Angular | Endpoint `bridge/server.py` | Método | Payload / Retorno |
|---|---|---|---|
| `CameraApiService.getStatus(refresh?)` | `/api/status` | `GET` | `{ nickname, device, settings, integrations, streams }` |
| `CameraApiService.ptz(req)` | `/api/ptz` | `POST` | `{ action, speed, point?, duration_ms? } → { ok }` |
| `CameraApiService.cruise(start)` | `/api/cruise` | `POST` | `{ start, horizontal: true } → { ok }` |
| `CameraApiService.siren(enable)` | `/api/siren` | `POST` | `{ enable } → { ok }` |
| `CameraApiService.audio(enabled)` | `/api/audio` | `POST` | `{ enabled } → { ok, enabled }` |
| `CameraApiService.talk(active)` | `/api/talk` | `POST` | `{ active } → { ok, active }` |
| `CameraApiService.updateSettings(patch)` | `/api/settings` | `POST` | `{ quality?, video_mode?, motion_sensitivity?, night_mode?, environment?, ai_enabled?, alert_people?, alert_pets? }` |
| `MediaApiService.getSnapshotUrl()` | `/api/snapshot.jpg` | `GET` | `image/jpeg` (com cache-buster `?t=timestamp`) |
| `MediaApiService.listRecordings()` | `/api/recordings` | `GET` | `{ items: RecordingClip[] }` |
| `MediaApiService.recordClip(sec=12)` | `/api/recordings/clip?duration_sec=12` | `POST` | `{ ok, name }` |
| `MediaApiService.getRecordingUrl(name)` | `/api/recordings/{name}` | `GET` | `video/mp4` |
| `MediaApiService.deleteRecording(name)` | `/api/recordings/{name}` | `DELETE` | `{ ok, deleted }` |
| `EventsApiService.listEvents(limit, label?)` | `/api/events` | `GET` | `{ items: DetectionEvent[] }` |
| `EventsApiService.analyzeNow()` | `/api/ai/analyze` | `POST` | `{ ok, event }` |
| `PushApiService.getVapidKey()` | `/api/push/vapid-public-key` | `GET` | `{ publicKey }` |
| `PushApiService.subscribe(sub)` | `/api/push/subscribe` | `POST` | `PushSubscriptionJSON → { ok }` |
| `PushApiService.testPush()` | `/api/push/test` | `POST` | `{ sent }` |

> **Autenticação interna (Segurança):** Quando `BRIDGE_INTERNAL_SECRET` estiver ativo no ambiente, o `HttpInterceptor` do Angular injeta `X-Bridge-Secret` apenas via proxy reverso / config de ambiente (nunca hardcoded no bundle público). Em desenvolvimento local (`ng serve`), usar `proxy.conf.json` redirecionando `/api` para `http://127.0.0.1:8000` e `/go2rtc` para `http://127.0.0.1:1984`.

---

## 5. Invariantes de Domínio (Regras que Nunca Podem Quebrar)

1. **Zero tema escuro na UI:** O app sempre inicia em `Light`. Tokens Dark existem apenas em `:root[data-theme="dark-reserve"]` para referência histórica, nunca expostos em toggle.
2. **Sem vidro sobre o vídeo:** Nunca aplicar `backdrop-filter` ou overlay de vidro sobre o conteúdo de vídeo em si — apenas nos grupos de comandos HUD (`HUD Top`, `HUD Bottom`), com opacidade reforçada (`0.72`) para contraste.
3. **Sem vidro na lista de gravações:** A lista de histórico (`Gravações por horário`) usa `surface/card` sólido (`#ffffff`) para preservar legibilidade.
4. **Rótulos sempre visíveis nos comandos:** Ícones na barra de ações (`Falar`, `Tirar foto`, `Gravar`, `Posições`, `Sirene`) e na navegação (`Ao vivo`, `Histórico`, `Ajustes`) SEMPRE exibem rótulo textual; controles sem texto visível (ex: engrenagem, som, IR, tela cheia, `+`) OBRIGATORIAMENTE têm `aria-label` descritivo em pt-BR.
5. **Nome da câmera limpo acima do vídeo:** Exibir apenas o nome da câmera (sem marca nem timestamp duplicado) acima do viewport de vídeo.
6. **Status Badge só para exceções:** Não repetir badge "Ao vivo" quando a tela já mostra a transmissão normal; reservar `StatusBadge` para `Connecting`, `Offline` ou `Siren`.
7. **Resiliência do stream:** Queda do WebSocket MSE deve reconectar com backoff exponencial (`1s → 2s → 4s → 8s`, max `15s`) e fallback automático para HLS nativo quando `ManagedMediaSource`/`MediaSource` não existir (iOS Safari antigo).


---

## 6. Diagramas de Estudo (Mermaid)

### 6.1. Máquina de Estados — Posição Salva (Hold 2000ms)

```mermaid
stateDiagram-v2
    [*] --> Pronta
    Pronta --> Iniciando : pointerdown (slot)
    Iniciando --> Pronta : pointerup < 350ms (goto_preset)
    Iniciando --> Salvando : hold >= 250ms
    Salvando --> Pronta : pointerup < 2000ms (cancela)
    Salvando --> Salva : hold == 2000ms (POST set_preset)
    Salva --> Pronta : após 1500ms (aria-live)
```

### 6.2. Fluxo de Navegação & Estado Ao Vivo

```mermaid
flowchart LR
    A["/live · 01 Dispositivos"] -->|Engrenagem| B["/live · 03 Controles A"]
    A -->|Switch Grade| C["/live/grid · 02 Grade"]
    C -->|Selecionar câmera| A
    C -->|Engrenagem| B
    B -->|Botão Posições| D["Popup · Posições Salvas (2s hold)"]
    A -->|Tela cheia| E["/live/fullscreen · 05"]
    B -->|Tela cheia| E
    E -->|Toque ou Esc| A
```
