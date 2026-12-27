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
