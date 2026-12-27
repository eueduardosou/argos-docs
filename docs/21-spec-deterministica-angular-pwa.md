---
title: 21 · Spec Determinística — Angular PWA (E0 → E5)
description: Plano determinístico de implementação do PWA Angular standalone com Signals, CSS Tokens puros e gates de validação por etapa.
---

# Argos (MotoCam Studio) — Spec Determinística de Implementação (Angular PWA)

> **Objetivo:** Permitir a implementação completa da Fase 1 (telas `01`, `02`, `03A`, `04`, `05`, `08`, `09`) no PWA Angular com **taxa mínima de erro**, zero ambiguidade de layout/tokens/API e validação determinística por evals em cada etapa (`E0` → `E5`).  
> **Docs irmãos obrigatórios:** [`DOMAIN_MODEL.md`](/19-domain-model-angular-pwa) · [`DESIGN_SYSTEM_LIQUID_GLASS.md`](/20-design-system-liquid-glass) · [`../evals/README.md`](/22-evals-validacao-por-etapa)

---

## 1. Stack e Dependências Travadas

| Camada | Escolha Travada | Motivo Determinístico |
|---|---|---|
| Framework | **Angular 19+** (Standalone Components, Signals, `@if`/`@for`, `provideRouter`, `provideHttpClient`, Zoneless-ready ou Zone padrão) | Zero `NgModule`, estado reativo previsível via `signal()` / `computed()` |
| PWA | `@angular/pwa` (`@angular/service-worker`) | Precaching de assets/fontes + integração Web Push VAPID com `bridge/dvr_ai_push.py` |
| Estilo | **CSS Custom Properties puros** (`tokens.css` + `liquid-glass.css` + `motion.css`) | 100% aderente aos tokens exatos do Figma, zero overhead de Tailwind/Material |
| Primitivos UI | `@angular/cdk` (`OverlayModule`, `A11yModule`, `LayoutModule`) | Focus trap, posicionamento do Popup de Posições, breakpoints responsivos, teclado |
| Ícones | `lucide-angular` | Traço geométrico consistente (`strokeWidth: 1.75`), tree-shakeable |
| Fontes | `@fontsource/inter` + `@fontsource/plus-jakarta-sans` | Offline-first no PWA, zero dependência de CDN externo |
| Streaming | WebSocket MSE (`go2rtc :1984/api/ws`) + fallback nativo HLS (`:1984/api/stream.m3u8`) | Reaproveita protocolo já validado em [`pwa/app.js`](/09-streaming-transcode-e-ios-mse) |
| Testes / Evals | Unitários (`ng test` / Vitest ou Karma headless) + Playwright (visual/a11y/E2E) + `node evals/run-evals.mjs` | Validação automatizada por etapa |

### Comandos exatos de bootstrap (Etapa E0)
```bash
# Preservar referência vanilla antes de migrar (opcional: branch git)
npx -y @angular/cli@latest new argos-pwa \
  --directory=pwa \
  --standalone \
  --routing \
  --style=css \
  --ssr=false \
  --skip-git \
  --force

cd pwa
npx ng add @angular/pwa --skip-confirmation
npm install @angular/cdk lucide-angular @fontsource/inter @fontsource/plus-jakarta-sans
```

---

## 2. Arquitetura de Pastas Determinística (`pwa/`)

```text
pwa/
├── angular.json
├── package.json
├── proxy.conf.json                         # /api -> http://127.0.0.1:8000 | /go2rtc -> http://127.0.0.1:1984
├── ngsw-config.json                        # Cache de fontes, app shell e assets; bypass /api e /go2rtc
├── public/
│   ├── manifest.webmanifest                # Argos, theme_color #f3f4f6, display standalone
│   └── icons/                              # App Icon Argos (192x192, 512x512, apple-touch-icon 180x180)
└── src/
    ├── index.html                          # viewport-fit=cover, apple-mobile-web-app-capable, lang="pt-BR"
    ├── main.ts
    ├── styles.css                          # Importa @fontsource, tokens.css, liquid-glass.css, motion.css
    ├── styles/
    │   ├── tokens.css                      # Semantic / Color (Light + Dark reserve) + Metrics + Typography
    │   ├── liquid-glass.css                # 4 tiers (.glass-surface, .glass-pill, .glass-hud, .glass-sheet) + @media fallbacks
    │   └── motion.css                      # argos-rec-pulse (2s) + --ease-tactile
    └── app/
        ├── app.config.ts                   # provideRouter, provideHttpClient, provideServiceWorker
        ├── app.routes.ts                   # Rotas exatas da Seção 3
        ├── app.component.ts                # Shell com <router-outlet> + <argos-floating-nav> (oculto em fullscreen)
        ├── core/
        │   ├── models/
        │   │   ├── camera.model.ts         # Entidades da Seção 2 do DOMAIN_MODEL.md
        │   │   ├── event.model.ts
        │   │   └── settings.model.ts
        │   ├── api/
        │   │   ├── camera-api.service.ts   # /api/status, /ptz, /cruise, /siren, /audio, /talk, /settings
        │   │   ├── media-api.service.ts    # /api/snapshot.jpg, /recordings, /recordings/clip, DELETE
        │   │   ├── events-api.service.ts   # /api/events, /api/ai/analyze
        │   │   └── push-api.service.ts     # /api/push/vapid-public-key, /subscribe, /test
        │   ├── stream/
        │   │   └── stream-player.service.ts# MSE WebSocket + backoff exponencial + fallback HLS
        │   └── state/
        │       ├── live.store.ts           # Signals da sessão Ao Vivo (camera, hud, controls, positions, rec, ptz)
        │       ├── history.store.ts        # Signals de eventos IA, filtro ('all'|'pet'|'person'), recordings
        │       └── settings.store.ts       # Signals de hardware + alertas + preferências + Web Push
        ├── shared/
        │   └── ui/
        │       ├── button/argos-button.component.ts
        │       ├── toggle/argos-toggle.component.ts
        │       ├── camera-pill/argos-camera-pill.component.ts
        │       ├── status-badge/argos-status-badge.component.ts
        │       ├── ptz-pad/argos-ptz-pad.component.ts
        │       ├── preset-chip/argos-preset-chip.component.ts
        │       ├── floating-nav/argos-floating-nav.component.ts
        │       ├── brand-icon/argos-brand-icon.component.ts
        │       └── video-viewport/argos-video-viewport.component.ts
        └── features/
            ├── live/
            │   ├── live-single.page.ts     # 01 · Dispositivos + 03 · Controles A (unificado via controlsOpen)
            │   ├── live-grid.page.ts       # 02 · Grade (Desktop: 1 destaque 878px + 2 laterais; Mobile: stack)
            │   ├── live-fullscreen.page.ts # 05 · Tela cheia (Desktop + iPhone landscape; tap/Esc volta)
            │   └── components/
            │       ├── camera-action-bar.component.ts   # Falar, Tirar foto, Gravar, Posições, Sirene
            │       └── positions-popup.component.ts     # Popup 2x2 Posições salvas (hold 2s)
            ├── history/
            │   ├── history.page.ts         # 04 · Histórico (Rich Pet Banner + Filtros + Lista sólida)
            │   └── alert-detail.page.ts    # 09 · Detalhe do Alerta de Pet (foto em destaque + download/share)
            └── settings/
                └── settings.page.ts        # 08 · Configuração Geral (Desktop 2 colunas / Mobile empilhado)
```

---

## 3. Mapa de Rotas & Transições Determinísticas

| Rota | Componente | Tela Figma | Exibe Floating Nav? | Regras de Transição |
|---|---|---|---|---|
| `/` | Redirect → `/live` | — | — | Default |
| `/live` | `LiveSinglePage` | `01 · Dispositivos` + `03 · Controles A` | Sim (`live`) | Engrenagem alterna `controlsOpen()`. Switch `Grade` → `/live/grid`. |
| `/live/grid` | `LiveGridPage` | `02 · Grade` | Sim (`live`) | Clicar em câmera → seleciona + `/live`. Clicar na engrenagem → seleciona + `/live?controls=1`. |
| `/live/fullscreen` | `LiveFullscreenPage` | `05 · Tela cheia` | **Não** | Toque no vídeo ou `Escape` → `location.back()` (fallback `/live`). |
| `/history` | `HistoryPage` | `04 · Histórico` | Sim (`history`) | Clicar no banner/evento → `/history/alert/:id`. |
| `/history/alert/:id` | `AlertDetailPage` | `09 · Detalhe do Alerta` | **Não** | Botão Voltar (top-left) → `/history`. |
| `/settings` | `SettingsPage` | `08 · Configuração Geral` | Sim (`settings`) | Toggles disparam `POST /api/settings` com feedback imediato e rollback em erro. |
| `**` | Redirect → `/live` | — | — | Fallback seguro |

> **Fase 2 (reservadas, não implementadas na Fase 1):** `/welcome` (`00`), `/login` (`06`/`06B`), `/cameras/add` (`07`/`07A`/`07B`). O FAB `+` na Fase 1 exibe um toast/dialog informativo `"Multi-câmera disponível na Fase 2"` (ou fica oculto atrás de `FEATURE_MULTI_CAMERA = false` no `environment.ts`).

---

## 4. Breakpoints & Matriz Responsiva

| Viewport | Largura | Layout | Navegação |
|---|---|---|---|
| **Mobile (iPhone 15 Pro Max ref.)** | `< 768px` (ref `430×932`) | 1 coluna, padding horizontal `16px`, vídeo `16:9` full-width (`radius: 22px`), `safe-area-inset` ativo | `Floating Pill Nav` (`320×50px`) + `FAB` (`50×50px`) fixos no rodapé (`bottom: calc(16px + env(safe-area-inset-bottom))`) |
| **Landscape Fullscreen** | `orientation: landscape` em `/live/fullscreen` | Vídeo `100vw × 100dvh`, `object-fit: contain`, zero chrome visível | Oculta; toque ou `Esc` sai |
| **Desktop** | `>= 1024px` (ref `1440×900`) | Container `max-width: 1344px`, padding `28px 48px`; `01/03`: 2 colunas (`video flex:1` + painel lateral `292px`); `02 Grade`: grid assimétrico (`2fr 1fr`); `08 Ajustes`: 2 colunas (`1fr 1fr`, gap `24px`) | `Floating Pill Nav` (`410×50px`) centralizado no rodapé (`bottom: 24px`) |

---

## 5. Plano de Implementação em 6 Etapas Determinísticas (`E0` → `E5`)

Cada etapa só pode avançar após passar **100% dos checks do seu Eval Gate** em [`evals/evals.manifest.json`](/22-evals-validacao-por-etapa#manifesto-de-evals).

### Etapa `E0` — Bootstrap Angular PWA + Proxy + Integração Docker
- **Ações:** Criar projeto Angular standalone em `pwa/`, adicionar `@angular/pwa`, instalar `@angular/cdk`, `lucide-angular`, `@fontsource/inter`, `@fontsource/plus-jakarta-sans`. Criar `proxy.conf.json` (`/api` → `localhost:8000`, `/go2rtc` → `localhost:1984`). Configurar `manifest.webmanifest` (Argos, `#f3f4f6`, `standalone`) e `index.html` (`pt-BR`, `viewport-fit=cover`). Atualizar `bridge/server.py` (se necessário para servir `pwa/dist/argos-pwa/browser` em produção).
- **Eval Gate:** `node evals/run-evals.mjs --stage E0` (estrutura, deps, manifest, proxy, `ng build` com exit code 0).

### Etapa `E1` — Design System Tokens + Liquid Glass + 8 Componentes Base
- **Ações:** Criar `tokens.css`, `liquid-glass.css`, `motion.css` com valores literais de [`DESIGN_SYSTEM_LIQUID_GLASS.md`](/20-design-system-liquid-glass). Implementar os 8 componentes em `src/app/shared/ui/` (`argos-button`, `argos-toggle`, `argos-camera-pill`, `argos-status-badge`, `argos-ptz-pad`, `argos-preset-chip`, `argos-floating-nav`, `argos-brand-icon`) + testes unitários cobrindo todas as variantes e estados de acessibilidade (`aria-label`, `role`, teclado).
- **Eval Gate:** `node evals/run-evals.mjs --stage E1` (verificação estática de tokens/glass/fallbacks + zero Tailwind + testes unitários dos componentes).

### Etapa `E2` — Camada Core (Domain Models + API Services + Stream Player + Signal Stores)
- **Ações:** Implementar `models/`, `api/` (todos os 17 endpoints de `bridge/server.py`), `stream-player.service.ts` (MSE WebSocket com backoff exponencial + fallback HLS), e `state/` (`LiveStore`, `HistoryStore`, `SettingsStore`).
- **Eval Gate:** `node evals/run-evals.mjs --stage E2` (build strict TypeScript + testes unitários dos stores, máquina de estados PTZ/Preset 2s e mock HTTP dos endpoints).

### Etapa `E3` — Fluxo Ao Vivo (`01 · Dispositivos`, `02 · Grade`, `03 · Controles A`, `05 · Tela cheia`)
- **Ações:** Implementar `ArgosVideoViewportComponent` (HUD Top: Som, IR, Engrenagem; HUD Bottom: Tela cheia; opacidade `0.66` ↔ `1.0` ao toque), `LiveSinglePage` (integrando `CameraActionBarComponent` + `ArgosPtzPad` + `PositionsPopupComponent` com hold 2s), `LiveGridPage` e `LiveFullscreenPage` (tap/Esc).
- **Eval Gate:** `node evals/run-evals.mjs --stage E3` (build + E2E/unit: alternar Única/Grade mantendo câmera, abrir Controles A pela engrenagem, PTZ nudge/teclado, hold 2s cancelar vs salvar, Gravar pulso vermelho 2s, Tela cheia + Esc).

### Etapa `E4` — Fluxo Histórico & Alertas (`04 · Histórico`, `09 · Detalhe do Alerta`)
- **Ações:** Implementar `HistoryPage` (Rich Pet Banner com snapshot + filtros `Tudo` / `Pets` / `Pessoas` + lista `Gravações por horário` em `surface/card` sólido + botão `Salvar vídeo` usando Web Share API no iOS com fallback `<a download>`). Implementar `AlertDetailPage` (`09`) exibindo foto/evento em alta resolução, confiança da IA e ação de salvar/compartilhar.
- **Eval Gate:** `node evals/run-evals.mjs --stage E4` (build + validação de filtros, ausência de glass na lista, download/share, navegação para detalhe e retorno).

### Etapa `E5` — Fluxo Ajustes (`08 · Configuração Geral`), Web Push, PWA Audit & Regressão Visual
- **Ações:** Implementar `SettingsPage` (Desktop 2 colunas / Mobile empilhado: Conta/Família placeholder Fase 2, Minhas câmeras lendo `/api/status`, Avisos `alert_pets`/`alert_people` + Push VAPID, Hardware `quality`/`video_mode`/`environment`/`motion_sensitivity`, Fotos e vídeos). Rodar build de produção, verificar `ngsw-config.json`, auditar contrastes, foco teclado, `prefers-reduced-motion`, `prefers-reduced-transparency` e screenshots comparativos em `430×932`, `844×390` e `1440×900`.
- **Eval Gate:** `node evals/run-evals.mjs --stage E5` (gate completo `E0..E5` + auditoria PWA/A11y/Visual).

---

## 6. Guardrails Anti-Erro (Proibições Explícitas)

1. **NÃO** instalar Tailwind CSS, Bootstrap ou Angular Material.
2. **NÃO** expor seletor de tema escuro (Dark mode) na interface.
3. **NÃO** aplicar `backdrop-filter` / Liquid Glass sobre a imagem do vídeo ou sobre os cards da lista de gravações.
4. **NÃO** aninhar `backdrop-filter` dentro de outro elemento com `backdrop-filter`.
5. **NÃO** deixar URLs temporárias do Figma (`figma.com/api/mcp/asset/...`) no código.
6. **NÃO** usar Google Fonts CDN em runtime (sempre importar `@fontsource/inter` e `@fontsource/plus-jakarta-sans` no bundle).
7. **NÃO** omitir `aria-label` em botões icon-only (Engrenagem, Som, IR, Tela cheia, Voltar, FAB `+`).
8. **NÃO** quebrar o `docker-compose.yml` nem os endpoints de `bridge/server.py`.

