# PRD-03 — Fluxo Ao Vivo Zero-Lag, Controles A (01 / 03), Áudio Real & Tela Cheia (05)

> **Etapa:** 3 de 7  
> **Dependências:** PRD-01 (DS Claro + Shell), PRD-02 (Sessão Autenticada)  
> **Referências Figma:**  
> - `01 · Dispositivos / Desktop` (`4:17`) & `iPhone` (`4:112`)  
> - `03 · Controles A / Desktop` (`14:399`) & `iPhone` (`14:44`)  
> - `05 · Tela cheia / Desktop` (`14:855`) & `Tela cheia horizontal / iPhone` (`14:838`)  
> **Fora de v4.0:** `02 · Grade` (adiado para v4.1) e `03B · Controles alternativos` (descartado).  
> **ADRs:** `ADR-007`, `ADR-012`, `ADR-014` · **Docs:** `docs/08`, `docs/09`, `docs/15`, `docs/16`

---

## 1. Objetivo

Entregar a experiência principal **Ao Vivo** no novo layout Claro (Apple HIG + HUD *Liquid Glass* sobre o vídeo) com **pipeline de mídia zero-lag**: WebRTC prioritário via `go2rtc` com fallback automático instantâneo para MSE, bootstrap desacoplado (vídeo abre sem esperar IOCTLs lentos), **áudio real** no bridge TUTK, seletor de câmeras (`Camera Pill`), **Controles A** (Falar, Foto, Gravar, Sirene + Posições salvas + PTZ) e **Tela cheia** com auto-hide — comprovando tudo com uma **Suíte de Performance Playwright** (TTFF, Reload, FPS e Live-Edge).

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Bootstrap Desacoplado (Zero Bloqueio na Abertura):**
   - Ao entrar em `/live`, o player conecta **imediatamente** à URL de stream da câmera ativa (armazenada em cache local / resposta rápida de `GET /api/v1/cameras`), rodando `syncWithBridge()` (status de hardware, storage, sensibilidade) em **paralelo** sem atrasar o primeiro frame.
2. **Player Híbrido `McVideoStageComponent` — WebRTC Prioritário + Fallback MSE:**
   - Tenta estabelecer **`RTCPeerConnection`** via `go2rtc` (`/api/ws?src={streamName}`, signaling `webrtc/offer` / `webrtc/candidate`) primeiro.
   - Se ICE/track não conectar em **`2.5s`** ou o navegador bloquear WebRTC, alterna **automaticamente e sem erro visível** para **MSE (`ManagedMediaSource` / `MediaSource`)** sobre WSS.
   - Na UI, o usuário vê apenas **Ao vivo** ou **Reconectando…** (nunca "WebRTC", "MSE", "ICE" ou "FPS" — `docs/08`).
   - Preserva todas as interações diretas existentes: zoom digital (`1× ↔ 2.0×` duplo-toque e pinch `1×..2.5×`), pan digital, arrastar/setas PTZ sobre o vídeo, HUD *Liquid Glass* no topo direito (**Som**, **Visão noturna**, **Ajustes da imagem** não-modal sem backdrop escuro) e **Tela cheia (`05`)** com auto-hide após `3s`.
3. **Layout `01 · Dispositivos` + `03 · Controles A` (Modo Claro):**
   - **Topo:** fila horizontal de **`McCameraPillComponent`** (`Câmera Sala`, demais câmeras cadastradas, e pílula `+ Adicionar` levando a `/cameras/add`).
   - **iPhone 15 Pro Max (`430×932`):** vídeo `16:9` com HUD *Liquid Glass* → barra de 4 ações redondas com rótulo (**Falar**, **Foto**, **Gravar**, **Sirene**) → **Posições salvas** (toque move; segurar `700ms` salva posição atual) → gravações recentes.
   - **Web (`1440×900`):** 2 colunas equilibradas — vídeo grande + barra de ações à esquerda; **Posições salvas** e **Mover câmera (PTZ)** à direita.
   - Ação **Foto** e **Gravar** integradas com feedback instantâneo (toast + atualização de lista); integração de exportação nativa no dispositivo será conectada no PRD-05.
4. **Áudio Real & Otimização de Pipe no Bridge Python (`services/tutk-bridge-python`):**
   - Em `tutk_client.py`: adicionar thread dedicada de áudio (`avRecvAudioData`) que detecta `codec_id` real (`0x8A` G.711u, `0x8B` G.711a, `0x8C` PCM, `0x88` AAC) e encaminha áudio via pipe/FIFO dedicado para o `ffmpeg` muxar vídeo (`-c:v copy`, zero re-encode) + áudio (`-c:a aac -b:a 64k` / `libopus` no `go2rtc`).
   - Reduzir `-analyzeduration` para `100000` (100ms) garantindo SPS+PPS+IDR completos no primeiro pacote; substituir `sleep(0.005)` fixo por backoff adaptativo (`0.001s` ativo) e fila bounded para desacoplar escrita no pipe da thread `avRecvFrameData2`.
   - Expor telemetria interna de diagnóstico (`/api/status` apenas para engenharia/testes, nunca na UI): `fps_actual`, `audio_codec`, `session_mode` (`P2P` / `LAN` / `Relay`).
5. **Suíte Automatizada de Performance de Mídia (`ADR-014`):**
   - Novo spec `e2e/media-performance.spec.ts` usando stream sintético/local determinístico que mede e valida:
     - **TTFF (Time to First Frame):** `< 1500 ms` no carregamento inicial;
     - **Tempo de Reload / Reconexão:** `< 1000 ms`;
     - **Estabilidade de FPS:** `droppedVideoFrames / totalVideoFrames < 5%` via `video.getVideoPlaybackQuality()`;
     - **Latência Live-Edge (MSE fallback):** `buffered.end - currentTime < 0.35s`.

### Fora do Escopo
- Tela `02 · Grade` (adiada para v4.1).
- Wizard de cadastro de novas câmeras (PRD-04).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Editar | `libs/design-system/src/lib/components/mc-video-stage.component.ts` | Implementar estratégia **WebRTC-first (`RTCPeerConnection` via `go2rtc` WS)** com fallback automático para MSE em `2.5s`, além de hooks de telemetria de teste (`data-transport`, TTFF). |
| Criar | `apps/web-angular/src/app/pages/live/live-page.component.ts` e `.html` | Página dedicada `/live` (`01 · Dispositivos` + `03 · Controles A` + `05 · Tela cheia`) em Modo Claro com `Camera Pill` e bootstrap desacoplado. |
| Editar | `apps/web-angular/src/app/camera-bridge.service.ts` | Suportar `cameraId` ativo, cache local da URL do stream para bootstrap imediato e chamadas paralelas de status/gravações. |
| Editar | `services/tutk-bridge-python/tutk_client.py` | Thread `avRecvAudioData`, detecção de `codec_id`, fila bounded H.264, `-analyzeduration 100000`, telemetria de FPS/áudio. |
| Editar | `services/tutk-bridge-python/go2rtc.yaml` | Garantir compatibilidade WebRTC + MSE + transcode sob demanda `#video=h264#audio=opus` para fontes H.265/áudio incompatível. |
| Criar | `services/tutk-bridge-python/tests/test_media_pipeline.py` | Testes de detecção de `codec_id` de áudio, integridade SPS+PPS+IDR e benchmark de latência da fila bounded. |
| Criar | `e2e/media-performance.spec.ts` | Suíte Playwright de performance (TTFF, Reload, Dropped Frames, Live-Edge, Fallback WebRTC → MSE). |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 3)

1. **Python (`python3 -m unittest discover -s services/tutk-bridge-python/tests -v`):**
   - Decodificação/mapeamento de `codec_id` (`0x8A`, `0x8B`, `0x8C`, `0x88`) validado.
   - Primeiro pacote do pipe contém SPS+PPS+IDR; benchmark sintético de throughput sem bloqueio de fila passa dentro do budget.
2. **Frontend Unit (`npm test` — Vitest):**
   - `McVideoStageComponent` inicia WebRTC primeiro e cai automaticamente para MSE quando ICE expira (`2.5s`) ou `RTCPeerConnection` não está disponível.
   - `LivePageComponent` abre conexão do player **antes** de `getStatus()` resolver (bootstrap desacoplado comprovado por teste com Promise pendente).
   - Hold-to-save (`700ms`) nas posições salvas e controles PTZ/Sirene/Falar funcionam sem regressão.
3. **E2E & Performance (`npm run test:e2e` — Desktop `1440×900` e iPhone 15 Pro Max `430×932`):**
   - `e2e/media-performance.spec.ts` verde em todos os 4 budgets (TTFF `< 1500ms`, Reload `< 1000ms`, Drops `< 5%`, Live-Edge `< 350ms`).
   - Tela cheia (`05`) oculta HUD após `3s` de inatividade e restaura ao tocar/mover o ponteiro.
   - **CLS `<= 0.001`** sob Slow 4G; zero termos técnicos expostos na tela.
