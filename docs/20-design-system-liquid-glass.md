---
title: 20 · Design System & Liquid Glass (Figma → CSS)
description: Tokens semânticos Light, 4 tiers de Liquid Glass com fallbacks de acessibilidade, 8 famílias de componentes e motion.
---

# Argos (MotoCam Studio) — Design System & Liquid Glass Specification

> **Stack travada:** CSS Custom Properties puros (zero Tailwind, zero Angular Material) + Angular Standalone Components + Angular CDK (`Overlay`, `A11y`, `Layout`) + `lucide-angular`.  
> **Extração direta do Figma:** Coleções `Semantic / Color`, `Semantic / Metrics`, `Text Styles`, `Effect Styles` e nós `type: "GLASS"` da página `05 · Protótipos`.

---

## 1. Tokens Semânticos (`src/styles/tokens.css`)

### 1.1. Cores — Paleta Light (Padrão Único)

| Token CSS | Variável Figma | Valor Light (Exato) | Uso |
|---|---|---|---|
| `--surface-canvas` | `surface/canvas` | `#f3f4f6` | Fundo da página |
| `--surface-subtle` | `surface/subtle` | `#eaecef` | Fundos secundários / divisórias suaves |
| `--surface-card` | `surface/card` | `#ffffff` | Cards de histórico, ajustes, listas |
| `--surface-elevated` | `surface/elevated` | `#ffffff` | Modais / cards elevados |
| `--surface-interactive` | `surface/interactive` | `#e6e8ee` | Track off de toggle, botões neutros |
| `--surface-glass` | `surface/glass` | `rgba(255, 255, 255, 0.82)` | Superfícies glass de alta legibilidade (nav pill, popups) |
| `--text-primary` | `text/primary` | `#111827` | Títulos, labels principais |
| `--text-secondary` | `text/secondary` | `#4b5563` | Subtítulos, metadados, abas inativas |
| `--text-muted` | `text/muted` | `#6b7280` | Legendas secundárias, nomes de arquivo |
| `--text-on-accent` | `text/on-accent` | `#ffffff` | Texto sobre `--accent-primary` e `--status-danger` |
| `--border-subtle` | `border/subtle` | `rgba(0, 0, 0, 0.09)` | Bordas de cards e separadores |
| `--border-strong` | `border/strong` | `rgba(0, 0, 0, 0.16)` | Bordas de inputs e hover |
| `--border-focus` | `border/focus` | `#2563eb` | Outline de foco teclado (`:focus-visible`) |
| `--accent-primary` | `accent/primary` | `#1d4ed8` | Botão primário, FAB adicionar |
| `--accent-soft` | `accent/soft` | `rgba(37, 99, 235, 0.12)` | Pill ativa, seleção Liquid Glass, botão Auto |
| `--accent-text` | `accent/text` | `#1d4ed8` | Texto de ação/seleção ativa |
| `--status-live` | `status/live` | `#16a34a` | Toggle On, ponto ao vivo |
| `--status-live-soft` | `status/live-soft` | `rgba(22, 163, 74, 0.14)` | Badge Live |
| `--status-warning` | `status/warning` | `#d97706` | Alertas de conexão/latência |
| `--status-danger` | `status/danger` | `#dc2626` | Sirene, gravação ativa, remover |
| `--status-danger-soft` | `status/danger-soft` | `rgba(220, 38, 38, 0.12)` | Badge Siren / alerta erro |

> **Paleta Dark (Reserva Histórica — NÃO expor toggle na UI):** `#0a0c10` canvas, `#12151c` subtle, `#171b24` card, `#1f2430` elevated, `#262c3a` interactive, `rgba(20, 24, 33, 0.72)` glass, `#f8fafc` text-primary, `#b4bdcc` text-secondary, `#8a94a6` text-muted, `#2563eb` accent-primary, `#7cb3ff` accent-text.

### 1.2. Métricas (Espaçamento & Raios — `Semantic / Metrics`)

```css
:root {
  /* Spacing (rem, raiz 100% = 16px) */
  --space-xs: 0.25rem;   /* 4px */
  --space-sm: 0.5rem;    /* 8px */
  --space-md: 0.75rem;   /* 12px */
  --space-lg: 1rem;      /* 16px */
  --space-xl: 1.5rem;    /* 24px */

  /* Border Radius */
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 22px;     /* Video viewport */
  --radius-xl: 28px;     /* Action dock / sheets */
  --radius-pill: 999px;  /* Nav pill, buttons, toggles, switches */
}
```

### 1.3. Tipografia (Unificada Argos + MotoCam)

Carregar via `@fontsource/inter` e `@fontsource/plus-jakarta-sans` (empacotamento offline-first para PWA — **zero dependência de Google Fonts CDN em runtime**!).

| Token / Classe | Família | Tamanho | Line-Height | Weight | Letter-Spacing | Uso |
|---|---|---|---|---|---|---|
| `.type-caption` | `Inter` | `0.75rem` (12px) | `1rem` (16px) | `500` | `0` | Labels sob ícones, timestamps, metadados |
| `.type-body` | `Inter` | `0.875rem` (14px) | `1.25rem` (20px) | `400` | `0` | Descrições de eventos, subtítulos |
| `.type-action` | `Inter` | `0.875rem` (14px) | `1.25rem` (20px) | `600` | `0` | Botões, tabs, nomes de câmera, switches |
| `.type-section` | `Inter` | `1rem` (16px) | `1.375rem` (22px) | `600` | `0` | Títulos de seção (`Câmeras`, `Mover câmera`, `Avisos`) |
| `.type-title` | `Plus Jakarta Sans`, `Inter` | `1.25rem` (20px) | `1.625rem` (26px) | `600` | `-0.015em` | Títulos de página (`Dispositivos`, `Histórico`, `Ajustes`) |
| `.type-display` | `Plus Jakarta Sans`, `Inter` | `1.75rem` (28px) | `2.125rem` (34px) | `700` | `-0.025em` | Heading Desktop Ajustes / Fase 2 Login |

---

## 2. Sistema Liquid Glass (Tradução Fiel de Figma `GLASS` para CSS)

No Figma, o protótipo usa **4 camadas de vidro** com parâmetros físicos (`GLASS: radius 6/12/15, refraction 0.72/0.57, depth 7/12, lightAngle -42°, lightIntensity 0.86, dispersion 0.13` + `INNER_SHADOW` especular superior + `DROP_SHADOW` azul-ardósia `rgba(23, 41, 71, ...)`).

No navegador (Safari iOS 17+/26, Chrome, Edge), traduzimos fielmente usando **4 tiers de classe utilitária** em `src/styles/liquid-glass.css`:

| Tier | Classe CSS | Uso no App | Fundo | Blur + Saturação | Borda Especular (Inner Rim) | Sombra Externa |
|---|---|---|---|---|---|---|
| **Tier 1 · Surface** | `.glass-surface` | Switch `Única/Grade`, Barra de Ações (`Controles A`), Direcional PTZ, Chips de Posição | `rgba(255, 255, 255, 0.54)` | `blur(14px) saturate(180%)` | `inset 0 1px 1px rgba(255, 255, 255, 0.78), inset 0 0 0 1px rgba(255, 255, 255, 0.35)` | `0 4px 14px -3px rgba(23, 41, 71, 0.105)` |
| **Tier 2 · Floating Pill** | `.glass-pill` | `Floating Pill Nav` (50px), `FAB / Adicionar` | `rgba(255, 255, 255, 0.82)` | `blur(24px) saturate(190%)` | `inset 0 1px 0 rgba(255, 255, 255, 0.85), inset 0 0 0 1px rgba(15, 23, 41, 0.06)` | `0 10px 30px -4px rgba(15, 23, 41, 0.10)` |
| **Tier 3 · Over-Video HUD** | `.glass-hud` | `HUD Top` (Som, IR, Engrenagem) e `HUD Bottom` (Tela cheia) sobre o vídeo | `rgba(255, 255, 255, 0.74)` | `blur(18px) saturate(175%)` | `inset 0 1px 1px rgba(255, 255, 255, 0.82)` | `0 2px 6px -1px rgba(23, 41, 71, 0.18)` |
| **Tier 4 · Sheet / Popup** | `.glass-sheet` | `Popup · Posições salvas`, modais sobrepostos | `rgba(255, 255, 255, 0.86)` | `blur(20px) saturate(185%)` | `inset 0 1px 0 rgba(255, 255, 255, 0.90), inset 0 0 0 1px rgba(15, 23, 41, 0.08)` | `0 16px 36px -8px rgba(15, 23, 41, 0.12)` |

### 2.1. Regras Obrigatórias de Degradação e Acessibilidade do Liquid Glass

```css
/* 1. Fallback sem backdrop-filter */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass-surface, .glass-pill, .glass-hud, .glass-sheet {
    background: rgba(255, 255, 255, 0.94);
  }
}

/* 2. Preferência do sistema por transparência reduzida (iOS / macOS Accessibility) */
@media (prefers-reduced-transparency: reduce) {
  .glass-surface, .glass-pill, .glass-hud, .glass-sheet {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: #ffffff;
    border: 1px solid var(--border-strong);
  }
}

/* 3. Movimento reduzido */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### 2.2. Regras de Ouro de Performance em Mobile (iPhone Safari PWA)
- Aplicar **no máximo 1 superfície de vidro por grupo de comandos** (nunca aninhar `backdrop-filter` dentro de outro `backdrop-filter` — isso dobra o custo de GPU e cria artefatos no WebKit).
- Nunca animar `backdrop-filter` diretamente; animar apenas `transform` e `opacity` (GPU-composited).
- Usar `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no shell mobile para respeitar Dynamic Island e Home Indicator em `display: standalone`.

---

## 3. Catálogo de Componentes (8 Famílias · 28 Variantes → Angular Standalone)

Todos os componentes vivem em `src/app/shared/ui/` com prefixo `argos-`, `ChangeDetectionStrategy.OnPush`, `input()`/`output()` signals e `host` bindings limpos:

| Família Figma (`03 · Componentes`) | Componente Angular | Variantes / Inputs | Dimensões Exatas |
|---|---|---|---|
| **Button** (`1:186`) | `argos-button` | `variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger'`, `size: 'sm' \| 'md'` | `height: 44px` (`sm: 36px`), `radius: 999px`, `padding: 0 18px`, `gap: 8px` |
| **Toggle Switch** (`1:215`) | `argos-toggle` | `checked: model<boolean>()`, `disabled`, `ariaLabel` | `51×31px`, `radius: 999px`, thumb `25×25px`, On=`#16a34a`, Off=`#e6e8ee` |
| **Camera Pill** (`1:210`) | `argos-camera-pill` | `state: 'active' \| 'inactive' \| 'add'` | `height: 44px` (header compacto `20px` sobre vídeo), `radius: 999px` |
| **Status Badge** (`1:199`) | `argos-status-badge` | `state: 'live' \| 'connecting' \| 'offline' \| 'siren'` | `height: 29px`, `radius: 999px`, `padding: 6px 12px`, `gap: 7px` |
| **Controle direcional · PTZ** (`13:130`) | `argos-ptz-pad` | `activeDirection`, `cruiseActive`, `(directionStart)`, `(directionStop)`, `(cruiseToggle)` | `208×208px`, `radius: 104px`, 5 botões `56×56px` (`radius: 28px`) em cruz + centro `Auto` |
| **Posição · salvamento** (`13:209`) | `argos-preset-chip` | `slot`, `label`, `state: 'ready' \| 'starting' \| 'saving' \| 'saved'`, `progress` | `154×56px` (grid 2×2 no popup `358×214px`), `radius: 16px`, hold `2000ms` |
| **Floating Pill Nav + FAB** (`37:360`, `37:426`, `44:155`) | `argos-floating-nav` | `activeTab: 'live' \| 'history' \| 'settings'`, `showFab` (Fase 2 / disabled tooltip na Fase 1) | Desktop: `410×50px` centralizado; Mobile: `320×50px` + FAB `50×50px` (`#1d4ed8`), `radius: 999px` |
| **App Icon · Argos** (`52:27`) | `argos-brand-icon` | `size: 'sm' \| 'md' \| 'lg'` (`40` / `72` / `88px`) | SVG estático com gradiente grafite-tinta + 3 traços arco + ponto focal azul |

---

## 4. Mapeamento de Ícones (`lucide-angular`)

Para consistência geométrica (stroke `1.75px`, `20×20px` nas barras, `18×18px` no HUD, `16×16px` em ações de lista):

| Ação / Elemento Figma | Ícone Lucide | Cor Padrão | Cor Ativa / Alerta |
|---|---|---|---|
| Ao vivo (Nav) | `Video` | `--text-secondary` | `--accent-text` |
| Histórico (Nav) | `History` | `--text-secondary` | `--accent-text` |
| Ajustes (Nav / Engrenagem) | `Settings` | `--text-secondary` / `--text-primary` | `--accent-text` |
| Som (On / Muted) | `Volume2` / `VolumeX` | `--text-primary` | `--accent-text` |
| Visão noturna · IR | `Moon` | `--text-primary` | `--accent-text` |
| Tela cheia (Enter / Exit) | `Maximize2` / `Minimize2` | `--text-primary` | `--accent-text` |
| Falar (Talkback) | `Mic` / `MicOff` | `--text-primary` | `--accent-text` |
| Tirar foto | `Camera` | `--text-primary` | `--accent-text` |
| Gravar / Parar | `CircleDot` / `Square` | `--text-primary` | `--status-danger` (pulso 2s) |
| Posições | `Crosshair` | `--text-primary` | `--accent-text` |
| Sirene | `Siren` | `--status-danger` | `--status-danger` (fill soft) |
| Adicionar câmera (+) | `Plus` | `--text-on-accent` (FAB) | — |
| Salvar vídeo | `Download` | `--text-primary` | — |
| Voltar | `ChevronLeft` | `--text-primary` | — |
| Setas PTZ | `ChevronUp` / `Right` / `Down` / `Left` | `--text-primary` | `--accent-text` |

---

## 5. Motion Tokens (`src/styles/motion.css`)

Extraído diretamente de `get_motion_context` (`14:125`) + física tátil:

```css
@keyframes argos-rec-pulse {
  0%   { opacity: 1; animation-timing-function: ease-in-out; }
  25%  { opacity: 0.28; animation-timing-function: ease-in-out; }
  50%  { opacity: 1; animation-timing-function: ease-in-out; }
  75%  { opacity: 0.28; animation-timing-function: ease-in-out; }
  100% { opacity: 1; }
}

.rec-pulse-dot {
  animation: argos-rec-pulse 2s linear infinite;
}

:root {
  --ease-tactile: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast: 150ms;
  --dur-normal: 240ms;
  --dur-sheet: 320ms;
}
```

