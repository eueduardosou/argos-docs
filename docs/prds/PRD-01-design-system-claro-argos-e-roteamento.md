# PRD-01 — Fundação: Design System Claro (Argos), Identidade Visual & Roteamento Angular 21

> **Etapa:** 1 de 7  
> **Dependências:** Nenhuma (fundação para todas as etapas seguintes)  
> **Referências Figma:** `02 · Padrões` (`0:1`), `03 · Componentes` (`1:2` — seções `30:92`, `30:93`, `30:94`, `52:2`)  
> **ADRs:** `ADR-001`, `ADR-007`, `ADR-008` · **Docs:** `docs/08`, `docs/16`

---

## 1. Objetivo

Migrar a base visual e estrutural do aplicativo de **MotoCam Studio (Dark Mode padrão, página única sem rotas)** para **Argos (Modo Claro padrão Apple HIG + Radix Colors, tipografia `Plus Jakarta Sans` + `Inter`, componentes oficiais da biblioteca `03 · Componentes` e roteamento Angular 21 Zoneless)**.

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Inversão do Tema Padrão para Modo Claro (`Semantic / Color · Light`):**
   - `:root` passa a definir o tema **Light** (`#F3F4F6` canvas, `#EAECEF` subtle, `#FFFFFF` card, `#FFFFFF 82%` glass, `#111827` primary text, `#4B5563` secondary text, `#1D4ED8` accent primary, `#16A34A` live, `#DC2626` danger).
   - `:root[data-theme="dark"]` mantém o Modo Escuro como reserva, com `McThemeService` inicializando em `'light'` por padrão (respeitando preferência explícita salva pelo usuário).
   - Effect styles oficiais em CSS Moderno (`@layer tokens, base, components, utilities;`):
     - `Elevation / Card Tactile` (inner specular highlight + 2 camadas de sombra ambiente + borda `6%`).
     - `Glass / Floating Pill` (`backdrop-filter: blur(24px) saturate(180%)` + borda especular).
     - `Glass / Expanded Sheet` (`backdrop-filter: blur(20px)` + borda especular).
   - Tipografia: carregar `Plus Jakarta Sans` (`600/700`, tracking `-0.025em` a `-0.035em`) para títulos e `Inter` (`400/500/600`) para controles/metadados com `font-display: swap` + fallback metrics para manter `CLS = 0.000`.
2. **Identidade Argos (PWA Manifest, Título e App Icon):**
   - Atualizar `apps/web-angular/src/index.html`, `manifest.webmanifest` (nome **Argos**, `short_name: Argos`, `theme_color: #F3F4F6`, `background_color: #F3F4F6`) e ícones PWA.
   - Novo componente **`McAppIconComponent`** (`App Icon · Argos`, Figma `52:27`): variantes `size: 'lg' | 'md' | 'sm'` (`88px / 72px / 40px`), squircle contínuo em gradiente `#111827 → #1E293B`, 3 traços geométricos mínimos brancos formando o arco / "A" + ponto focal azul `#60A5FA`.
3. **Novos Componentes na Biblioteca `libs/design-system`:**
   - **`McSocialLoginButtonComponent`** (`Social Login Button`, Figma `52:39`): `brand: 'google' | 'apple'`, `loading`, `disabled`, `badge` (ex.: *"Em breve"*). Google com ícone "G" 4 cores oficial em pílula branca `#FFFFFF`; Apple com ícone branco oficial em pílula preta `#000000`. Altura mínima `52px`.
   - **`McCameraPillComponent`** (`Camera Pill`, Figma `1:210`): `state: 'active' | 'inactive' | 'add'`, altura `44px`, indicador de status ao vivo opcional, suporte a teclado/ARIA (`role="tab"` ou botão).
   - **Atualização de Componentes Existentes para Light Mode + Spec v4:**
     - `McButtonComponent` (`primary`, `secondary`, `ghost`, `danger` — altura `>= 44px`).
     - `McBadgeComponent` (`live`, `connecting`, `offline`, `siren`).
     - `McSwitchRowComponent` (Toggle Switch `51×31px` Apple HIG).
     - `McPtzPadComponent` & `McPositionBarComponent` (alinhamento de contraste no Light Mode).
   - **Floating Nav Bar & Shell Responsivo (`McAppShellComponent`):**
     - **iPhone 15 Pro Max (`430×932`):** barra flutuante inferior *Glass / Floating Pill* com 3 abas fixas (**Ao vivo**, **Histórico**, **Ajustes**) + `safe-area-inset-bottom`.
     - **Web (`1440×900`):** navegação lateral/superior limpa com identidade `App Icon · Argos (Sm)` + 3 abas fixas, sem quebrar layout ao alternar rotas.
4. **Roteamento Angular 21 (`apps/web-angular/src/app/app.routes.ts`):**
   - Definir rotas explícitas com lazy-loading por fluxo:
     - `/` → Chegada (`00`, redireciona para `/live` se autenticado)
     - `/login` → Acesso familiar (`06` / `06B`)
     - `/live` → Dispositivos / Ao vivo (`01` / `03` / `05`)
     - `/cameras/add` → Adicionar câmera (`07` / `07A` / `07B`)
     - `/history` → Histórico (`04`)
     - `/history/:eventId` → Detalhe do alerta de pet (`09`)
     - `/settings` → Configuração geral (`08`)
   - Preservar todos os fluxos existentes do app v3 funcionando dentro de `/live`, `/history` e `/settings` para zero regressão enquanto as etapas 2–6 são entregues.
5. **Storybook Atualizado:**
   - Stories para `McAppIconComponent`, `McSocialLoginButtonComponent`, `McCameraPillComponent` e validação visual de todos os componentes existentes em Light Mode padrão.

### Fora do Escopo
- Lógica real de autenticação (PRD-02) ou troca de stream WebRTC (PRD-03).
- Alterações no backend `.NET 9` ou bridge Python.

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Editar | `libs/design-system/styles/tokens.css` | Inverter `:root` para Light Mode oficial (`docs/16`), adicionar tokens `Plus Jakarta Sans` + effect styles (`--shadow-card-tactile`, `--glass-pill`, `--glass-sheet`), mover Dark para `[data-theme="dark"]`. |
| Editar | `libs/design-system/styles/components.css` | Ajustar componentes existentes para o tema Light padrão e adicionar classes dos novos componentes (sem cards aninhados). |
| Editar | `libs/design-system/src/lib/services/mc-theme.service.ts` | Default `'light'` e persistência de tema. |
| Criar | `libs/design-system/src/lib/components/mc-app-icon.component.ts` | `App Icon · Argos` (`lg/md/sm`). |
| Criar | `libs/design-system/src/lib/components/mc-social-login-button.component.ts` | `Social Login Button` (Google 4 cores / Apple preto). |
| Criar | `libs/design-system/src/lib/components/mc-camera-pill.component.ts` | `Camera Pill` (`active/inactive/add`). |
| Criar | `libs/design-system/src/lib/stories/*.stories.ts` | Stories dos 3 novos componentes. |
| Editar | `libs/design-system/src/public-api.ts` | Exportar novos componentes. |
| Editar | `apps/web-angular/src/index.html` | Título **Argos**, fontes `Plus Jakarta Sans` + `Inter`, meta `theme-color`. |
| Editar | `apps/web-angular/src/app/app.routes.ts` | Registrar árvore de rotas v4 com `provideRouter`. |
| Editar | `apps/web-angular/src/app/app.ts` e `app.html` | Converter raiz em shell com `<router-outlet>` + barra flutuante/lateral mantendo funcionalidades atuais intactas. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 1)

1. **Build:** `npm run build` e `npm run build-storybook` passam sem erros.
2. **Unit Tests (`npm test` — Vitest):**
   - `McThemeService` inicializa em `'light'` por padrão e alterna corretamente para `'dark'`.
   - `McAppIconComponent` renderiza os 3 tamanhos (`88px`, `72px`, `40px`) com SVG geométrico correto.
   - `McSocialLoginButtonComponent` renderiza variantes `google` e `apple`, respeita `disabled`/`loading` e emite clique.
   - `McCameraPillComponent` renderiza estados `active`, `inactive`, `add` com `aria-selected`/`aria-pressed`.
   - Roteamento resolve `/live`, `/history`, `/settings` sem quebrar a suíte atual (`app.spec.ts`).
3. **E2E (`npm run test:e2e` — Playwright `1440×900` e `430×932`):**
   - App carrega em **Modo Claro** (`background-color` compatível com `#F3F4F6`).
   - Todos os botões/tabs possuem altura/largura tátil `>= 44px`.
   - **CLS `<= 0.001`** sob Slow 4G com cache desabilitado em ambos os viewports.
   - Navegação entre abas **Ao vivo**, **Histórico** e **Ajustes** atualiza a URL (`/live`, `/history`, `/settings`) e preserva estado sem reload.
