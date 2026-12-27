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
