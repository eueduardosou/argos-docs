# 15 — Domain Model v4: Argos — Hub de Segurança Multi-Câmeras, Auth Familiar, Mídia Zero-Lag & Independência de Libs

Especificação consolidada via `/grill-with-docs` (ADRs `009` a `014`) definindo a evolução do **Argos** (ex-*MotoCam Studio*) para um **Hub de Segurança Multi-Câmeras** com identidade própria, Landing Page de chegada, Login centrado Google/Apple, alertas ricos de pet com foto em bucket GCS, salvamento nativo no dispositivo, pipeline de vídeo/áudio zero-lag e provas automatizadas de performance.

---

## 1. Bounded Contexts e Modelo de Domínio (v4)

```mermaid
flowchart TB
    subgraph Auth["Contexto: Acesso Familiar (ADR-009)"]
        FM["FamilyMember\n(email, provider: google|apple, role)"]
    end

    subgraph Hub["Contexto: Hub de Câmeras (ADR-013)"]
        CAM["Camera\n(id, name, slug, protocol, capabilities, status)"]
        CRED["CameraCredentials\n(AES-GCM encrypted secret / URI)"]
        PROV["StreamProvisioner\n(go2rtc REST API + Optional TUTK Plugin)"]
    end

    subgraph Media["Contexto: Mídia & Performance (ADR-011 / ADR-012)"]
        SES["StreamSession\n(WebRTC primary -> MSE fallback, audio, TTFF)"]
        EXP["DeviceMediaExport\n(Web Share iOS / File Picker Desktop, Compact Naming)"]
    end

    subgraph Alerts["Contexto: Detecção & Alertas Ricos (ADR-010)"]
        EVT["AiDetectionEvent\n(id, cameraId, labels, confidence, summary, snapshotGcsPath, clipGcsPath)"]
        PUSH["RichWebPush\n(VAPID + image URL + deep-link)"]
    end

    FM --> CAM
    CAM --> CRED
    CAM --> PROV
    PROV --> SES
    SES --> EXP
    PROV --> EVT
    EVT --> PUSH
```

### Entidades & Agregados (Cloud Firestore)
- **`cameras/{cameraId}`**:
  - `id`, `name` (ex.: `"Câmera Sala"`), `slug` (ex.: `"Camera_Sala"`), `protocol` (`"rtsp" | "onvif" | "tapo" | "intelbras" | "hikvision" | "dahua" | "reolink" | "webrtc" | "tutk_motorola"`), `streamName` (chave no `go2rtc`), `encryptedConfig` (credenciais/URI cifradas com AES-256-GCM), `capabilities` (`ptz`, `siren`, `nightVision`, `twoWayAudio`, `presets`), `createdAt`, `updatedAt`.
- **`events/{eventId}`**:
  - `id`, `cameraId`, `cameraName`, `createdAt`, `labels` (`["pet"]`, `["person"]`), `petKind` (`"cachorro" | "gato" | "pet" | null`), `confidence`, `summary`, `snapshotGcsPath` (`events/{cameraId}/{eventId}.jpg`), `clipGcsPath`, `clipFriendlyName`.
- **`presets/{cameraId}_{slot}`**:
  - `cameraId`, `slot` (1..8), `label`, `pan`, `tilt`.
- **`push_subscriptions/{hash}`**:
  - `endpoint`, `p256dh`, `auth`, `userEmail`, `createdAt`.
- **`family_members/{email}`**:
  - `email`, `role` (`"admin" | "member"`), `enabled`.

---

## 2. Nomenclatura Compacta User-Friendly (ADR-011)

Função determinística compartilhada (Python + TypeScript):

```text
{CameraSlug}_{Contexto}_{YYYY-MM-DD}_{HH}-{MM}.{ext}
```

Exemplos reais:
- Alerta de pet (vídeo): `Camera_Sala_Pet_2026-12-26_17-04.mp4`
- Alerta de pet (foto): `Camera_Sala_Pet_2026-12-26_17-04.jpg`
- Foto manual: `Camera_Sala_Foto_2026-12-26_17-04.jpg`
- Gravação manual: `Camera_Sala_Manual_2026-12-26_17-04.mp4`

Regras de normalização de `CameraSlug`:
1. Remover acentos (`NFD` + strip combining marks): `Câmera apto 203` → `Camera_apto_203`.
2. Substituir espaços/pontuação por `_` e remover caracteres inválidos de filesystem (`/\:*?"<>|`).
3. Colapsar múltiplos `_` e limitar a 32 caracteres.

---

## 3. Estudo Profundo: Decode, Encode, Máximo FPS e Zero-Lag (ADR-012)

### 3.1 Gargalos Reais Identificados no Código Atual
1. **Bootstrap bloqueante no PWA:** `App.ngOnInit()` chama `syncWithBridge()` → `.NET API` → `tutk-bridge` → executa 5 IOCTLs TUTK sequenciais (`DEVINFO`, `GET_STREAMCTRL`, `GET_VIDEOMODE`, `GET_MOTION`, `GET_NIGHT_MODE`, até 1–3s) antes de preencher `liveMseUrl` e iniciar o player.
   - **Correção:** Conectar o player imediatamente usando a URL do stream da câmera ativa (em cache local / `config.json` / lista de câmeras), em paralelo com `syncWithBridge()`.
2. **MSE-only sem WebRTC:** `mc-video-stage.component.ts` só abre `type: "mse"` (WebSocket + fMP4 + `SourceBuffer` + `chaseLiveEdge` a cada 250ms).
   - **Correção:** Tentar **WebRTC (`RTCPeerConnection` via `go2rtc` WS signaling)** primeiro (latência típica 80–200ms, sem buffering de segmentos fMP4, suporte nativo a áudio bidirecional) com **fallback automático instantâneo para MSE** se o ICE não conectar em `2.5s` ou se o browser bloquear WebRTC.
3. **Áudio ausente no pipeline TUTK:** `tutk_client.py` envia `IOTYPE_START_AUDIO`, mas nunca chama `avRecvAudioData` e o FFmpeg só recebe vídeo H.264 puro (`-f h264 -i pipe:0`).
   - **Correção:** Adicionar thread dedicada de áudio (`avRecvAudioData`) que inspeciona o `codec_id` real do frame de áudio (ex.: `0x8A` G.711u, `0x8B` G.711a, `0x8C` PCM, `0x88` AAC) e alimenta um pipe dedicado (ou FIFO) para o FFmpeg muxar vídeo (`-c:v copy`, **zero re-encode**) + áudio (`-c:a aac -b:a 64k` / `libopus` via `go2rtc`).
4. **Latência no FFmpeg e Loop TUTK:**
   - Reduzir `-analyzeduration` de `500000` (500ms) para `100000` (100ms) após garantir SPS+PPS+IDR completos no primeiro envio; remover `time.sleep(0.005)` excessivo usando backoff adaptativo (`0.001s` quando ativo); desacoplar escrita no pipe via fila bounded (evitando bloquear a thread `avRecvFrameData2` quando o pipe dá backpressure).
5. **Teto de FPS da Motorola MDY2500 vs. Câmeras IP:**
   - Na MDY2500 (`FW 2.0.7.9`), o encoder H.264 interno opera a ~12.4–15 fps em 1080p (limitado pelo SoC/ISP da câmera em modo Live `0x719=(0,0)` e `quality=0`, sendo piorado para `0.6 fps` se cair em modo Relay `mode=1` ou `0x719=(0,1)`). Garantir **P2P direto (`mode=0`) / LAN (`mode=2`)**, `avClientSetMaxBufSize(2000)` e medição contínua de FPS real + `session_mode` na telemetria.
   - Em câmeras IP padrão (RTSP/ONVIF/Tapo/Intelbras), `go2rtc` entrega **25–30 fps nativos em pass-through H.264** (`-c:v copy`).
6. **Decode/Encode para Câmeras Multi-Marca (H.264 vs H.265/HEVC):**
   - **H.264 (AVC):** Pass-through puro (`0%` transcode) do RTSP/TUTK até WebRTC/MSE.
   - **H.265 (HEVC):** Muitas câmeras 2K/4K (Tapo, Intelbras, Hikvision) usam H.265 no sub/main stream. WebRTC no Chrome/Safari exige H.264/VP8/AV1; o `go2rtc` resolve isso automaticamente declarando a fonte com fallback `ffmpeg:...#video=h264#audio=opus` sob demanda (transcode só ativa se um cliente exigir codec incompatível).

---

## 4. Análise de Independência das Bibliotecas Proprietárias (`.so` TUTK)

| Componente / Tipo de Câmera | Usa `.so` Proprietária? | Protocolo Aberto Utilizado |
| --- | --- | --- |
| **PWA Angular 21 + API .NET 9 + Firestore + GCS** | **Não (0%)** | HTTPS/REST, JWT, WebRTC, MSE, Web Push |
| **Câmeras IP (RTSP, ONVIF, Tapo, Intelbras, Hikvision, Dahua, Reolink, HomeKit)** | **Não (0%)** | `go2rtc` open-source (RTSP/RTP, ONVIF SOAP, WS-Discovery, WebRTC) |
| **Motorola MDY2500 (FW `2.0.7.9`)** | **Sim (isolado em plugin opcional)** | TUTK Kalay UDP P2P (0 portas TCP abertas; handshake criptografado com License Key VTech) |

**Conclusão técnica:** Não é seguro nem sustentável tentar reimplementar o handshake UDP criptografado da ThroughTek/Kalay do zero (quebra a qualquer atualização de servidor master da Kalay e exige a License Key proprietária). A solução arquiteturalmente superior é **inverter a dependência**: o MotoCam Studio torna-se um **Hub 100% open-source** baseado em `go2rtc`, onde o adaptador TUTK é apenas um **plugin opcional desacoplado** (`TUTK_PLUGIN_ENABLED=true|false`) — se você trocar ou adicionar câmeras ONVIF/RTSP/Tapo/Intelbras, o sistema inteiro roda sem carregar um único byte proprietário!

---

## 5. Estratégia de Testes que Comprovam Tudo (ADR-014)

1. **Testes Unitários Python (`pytest`):**
   - Nomenclatura compacta (`format_media_filename`), upload de snapshot de pet para GCS + payload de Web Push com `image`, `CameraRegistry` multi-câmera + provisionamento dinâmico na API do `go2rtc`, decodificação/detecção de codec de áudio TUTK e benchmark sintético de throughput/latência do pipe H.264.
2. **Testes Unitários & Integração .NET 9 (`xUnit`):**
   - Validação de JWT + Allowlist familiar (`401` sem token, `403` e-mail fora da allowlist, `200` autorizado), CRUD de câmeras com criptografia AES-GCM de credenciais, webhook de alerta de pet salvando `snapshotGcsPath` e retornando Signed URL.
3. **Testes Unitários Angular (`Vitest`) + E2E Performance Harness (`Playwright`):**
   - Auth guard (Google + Apple feature-flag), Wizard de adição de câmera (3 fluxos), `DeviceMediaExportService` (Web Share API vs File Picker/Download + nome amigável).
   - **Performance Suite (Playwright + stream sintético/real):** mede e valida budgets objetivos para:
     - **TTFF (Time to First Frame)** no carregamento inicial (`< 1500 ms` local / budget configurável);
     - **Tempo de Reload / Reconexão** (`< 1000 ms`);
     - **FPS efetivo** via `video.getVideoPlaybackQuality()` (`droppedVideoFrames / totalVideoFrames < 5%`);
     - **Latência live-edge** (`buffered.end - currentTime < 0.35s`).
