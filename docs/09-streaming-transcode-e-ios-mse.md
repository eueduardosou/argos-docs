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
