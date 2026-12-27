# 01 — Cenários de Teste TDD & Seams Oficiais — Argos v4

> **Metodologia:** Test-Driven Development (**Red → Green** em **fatias verticais**, 1 cenário por vez).  
> **Anti-padrões bloqueados:**
> - **Sem horizontal slicing:** os testes em código são escritos **1 fatia vertical por vez** durante a execução de cada PRD (não todos em lote antes da implementação).
> - **Sem acoplamento a implementação:** zero testes de métodos privados, zero asserção em ordem/contagem de chamadas internas, zero leitura direta de banco/memória pulando a interface pública.
> - **Sem testes tautológicos:** todo valor esperado vem de literal conhecido da especificação (Figma, `docs/08`, `docs/15`, `docs/16`, ADRs), nunca recomputado pela mesma lógica do código.
> - **Mocks apenas nas fronteiras do sistema:** rede/HTTP, `go2rtc` REST, APIs do navegador (`RTCPeerConnection`, `navigator.share`, `showSaveFilePicker`), relógio/timers e SDKs externos (Firebase/GCS/VAPID).

---

## 1. Seams Sob Teste (Confirmação Prévia Obrigatória)

Antes de escrever o primeiro teste Red da Etapa 1, estes são os **7 seams públicos** onde os testes viverão:

| # | Seam (Fronteira Pública) | Runner | O que captura (Catches) | O que não captura (Misses) |
| --- | --- | --- | --- | --- |
| **S1** | **Componentes do Design System (`libs/design-system`)** — inputs/outputs, DOM renderizado, ARIA, `McThemeService` | `Vitest` + `jsdom` | Contrato visual/semântico, tema padrão claro, estados (`active/inactive/add`, `google/apple`), acessibilidade básica | Renderização real de CSS/blur/fontes e layout shift (`CLS`) |
| **S2** | **Páginas, Rotas, Guards & Serviços Angular (`apps/web-angular`)** — renderização via Router + `HttpTestingController`/SDK boundary | `Vitest` + `jsdom` | Fluxos de estado, auth guard, interceptação `401/403`, bootstrap desacoplado, filtros, exportação nativa | Comportamento real de navegador/viewport, WebRTC/MSE real e gestos touch |
| **S3** | **HTTP API Pública `.NET 9` (`WebApplicationFactory` em `/api/v1/**` e `/internal/webhooks/**`)** | `xUnit` | Autenticação (`401/403/200`), allowlist familiar, CRUD multi-câmera, cifragem AES-GCM em repouso, contratos JSON, webhooks | Integração real com Google JWKS, Cloud Firestore e Bucket GCS (cobertos em S7) |
| **S4** | **Módulos de Domínio & HTTP Bridge Python (`services/tutk-bridge-python`)** | `unittest` | Detecção de `codec_id` de áudio, integridade SPS+PPS+IDR, fila bounded sem bloqueio, nomenclatura compacta, boot sem `.so` (`TUTK_PLUGIN_ENABLED=false`), provisionamento `go2rtc` | Comportamento físico do hardware Motorola MDY2500 na rede |
| **S5** | **Fluxos E2E & Layout Shift nos 2 Viewports (`1440×900` e `430×932`, Slow 4G, cache off)** | `Playwright` | Jornadas ponta a ponta reais, paridade Desktop/iPhone, `CLS <= 0.001`, alvos táteis `>= 44px`, ausência de jargões técnicos | Latência/instabilidade de câmera física remota |
| **S6** | **Harness de Performance de Mídia (`e2e/media-performance.spec.ts`)** | `Playwright` | Budgets reais de **TTFF (`< 1500ms`)**, **Reload (`< 1000ms`)**, **Dropped Frames (`< 5%`)**, **Live-Edge (`< 350ms`)** e fallback WebRTC → MSE | Degradação exclusiva de rede 4G/5G móvel em campo |
| **S7** | **Adaptadores Cloud Real (Etapa 7 — Firebase Auth, Firestore, GCS, Web Push VAPID)** | `xUnit` + `Vitest` + Emulators | Validação RS256 JWKS, persistência real entre reinícios, Signed URLs V4, payload Push com `image` e deep-link no Service Worker | Quotas/IAM mal configurados fora do ambiente de staging/emulador |

---

## 2. Cenários de Teste TDD por PRD (Ordem de Fatias Verticais)

### PRD-01 — Design System Claro (Argos) & Roteamento

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-01.1** | S1 | `Vitest` | **Dado** que o usuário nunca escolheu um tema, **quando** `McThemeService` inicializa, **então** o tema ativo é `'light'` e `document.documentElement.dataset.theme` não força `'dark'`. |
| **TDD-01.2** | S1 | `Vitest` | **Dado** o tema `'light'` ativo, **quando** o usuário alterna para `'dark'` e recria o serviço, **então** o tema restaurado é `'dark'`. |
| **TDD-01.3** | S1 | `Vitest` | **Dado** `McAppIconComponent` com `size="lg"`, `"md"` e `"sm"`, **quando** renderizado, **então** o elemento possui dimensões `88px`, `72px` e `40px` respectivamente e contém o ponto focal azul `#60A5FA`. |
| **TDD-01.4** | S1 | `Vitest` | **Dado** `McSocialLoginButtonComponent` com `brand="google"` ou `"apple"`, **quando** clicado habilitado, **então** emite o evento de clique; **quando** `disabled=true` com `badge="Em breve"`, **então** exibe *"Em breve"* e não emite clique. |
| **TDD-01.5** | S1 | `Vitest` | **Dado** `McCameraPillComponent` nos estados `'active'`, `'inactive'` e `'add'`, **quando** renderizado, **então** expõe `aria-pressed="true"` apenas no estado `'active'` e rótulo acessível no estado `'add'`. |
| **TDD-01.6** | S2 | `Vitest` | **Dado** o roteador Angular v4 configurado, **quando** navega para `/live`, `/history` e `/settings`, **então** cada rota carrega sua visão correspondente sem perder estado compartilhado da shell. |
| **TDD-01.7** | S5 | `Playwright` | **Dado** o app aberto em `1440×900` e `430×932` sob Slow 4G (cache off), **quando** carrega pela primeira vez, **então** o fundo está em Modo Claro (`rgb(243, 244, 246)`), todos os botões interativos têm altura/largura `>= 44px` e `CLS <= 0.001`. |

---

### PRD-02 — Fluxo de Chegada (00) & Acesso Familiar (06 / 06B)

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-02.1** | S3 | `xUnit` | **Dado** uma requisição sem header `Authorization` para `GET /api/v1/auth/me` ou `GET /api/v1/camera/status`, **quando** enviada à API `.NET 9`, **então** retorna `HTTP 401 Unauthorized`. |
| **TDD-02.2** | S3 | `xUnit` | **Dado** um token válido de conta fora da allowlist familiar (`visitante@externo.local`), **quando** chama `GET /api/v1/auth/me`, **então** retorna `HTTP 403 Forbidden` com `{ "code": "family_access_denied" }`. |
| **TDD-02.3** | S3 | `xUnit` | **Dado** um token válido de membro autorizado (`eduardo@familia.local`), **quando** chama `GET /api/v1/auth/me`, **então** retorna `HTTP 200 OK` com `email: "eduardo@familia.local"` e `role: "admin"`. |
| **TDD-02.4** | S3 | `xUnit` | **Dado** a rota `GET /api/v1/alexa/stream` com `X-Alexa-Skill-Secret` válido (sem Bearer JWT), **quando** chamada, **então** continua retornando `HTTP 200 OK` (sem regressão na integração Alexa). |
| **TDD-02.5** | S2 | `Vitest` | **Dado** usuário anônimo, **quando** tenta navegar diretamente para `/live`, `/history` ou `/settings`, **então** `authGuard` bloqueia e redireciona para `/login`. |
| **TDD-02.6** | S2 | `Vitest` | **Dado** usuário já autenticado, **quando** acessa `/`, **então** é redirecionado automaticamente para `/live`. |
| **TDD-02.7** | S2 | `Vitest` | **Dado** usuário na tela `/login` clicando em **Continuar com Google** com conta negada (`403`), **quando** a API recusa, **então** a tela exibe exatamente `Conta fora da família autorizada` sem códigos HTTP; ao clicar em **Tentar outra conta**, limpa o estado de erro. |
| **TDD-02.8** | S5 | `Playwright` | **Dado** visitante em `/` nos viewports `1440×900` e `430×932`, **quando** clica em `Entrar →` → `Continuar com Google`, **então** entra em `/live` com `CLS <= 0.001`, zero cards aninhados em `00`/`06`/`06B` e zero siglas técnicas na tela. |

---

### PRD-03 — Ao Vivo Zero-Lag, Controles A (01 / 03), Áudio Real & Tela Cheia (05)

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-03.1** | S4 | `unittest` | **Dado** frames de áudio TUTK com `codec_id` `0x8A` (G.711u), `0x8B` (G.711a), `0x8C` (PCM) e `0x88` (AAC), **quando** inspecionados pelo demuxer de áudio, **então** cada codec é mapeado para o formato FFmpeg correto sem exceção e frames desconhecidos são descartados com segurança. |
| **TDD-03.2** | S4 | `unittest` | **Dado** uma sequência de NALUs H.264 iniciando por P-frames seguidos de SPS+PPS+IDR, **quando** alimentados no pipe de saída, **então** o primeiro bloco entregue ao FFmpeg começa obrigatoriamente em SPS+PPS+IDR e a fila bounded nunca bloqueia a thread produtora sob backpressure. |
| **TDD-03.3** | S2 | `Vitest` | **Dado** `LivePageComponent` com URL de stream em cache e `getStatus()` pendente (Promise não resolvida), **quando** o componente inicializa, **então** `McVideoStageComponent` recebe a URL de stream imediatamente sem aguardar `getStatus()`. |
| **TDD-03.4** | S1 | `Vitest` | **Dado** `McVideoStageComponent` com suporte a `RTCPeerConnection`, **quando** conecta ao stream, **então** tenta transporte `webrtc` primeiro; **quando** o ICE não completa em `2500ms` (fake timers), **então** alterna automaticamente para `mse` sem exibir erro técnico ao usuário. |
| **TDD-03.5** | S2 | `Vitest` | **Dado** `LivePageComponent` em `03 · Controles A`, **quando** o usuário dá toque curto em uma posição salva, **então** move a câmera (`gotoPreset`); **quando** segura por `700ms`, **então** salva a posição atual (`savePreset`). |
| **TDD-03.6** | S6 | `Playwright` | **Dado** stream determinístico local em `1440×900` e `430×932`, **quando** `/live` abre e recarrega, **então** cumpre todos os budgets: **TTFF `< 1500ms`**, **Reload `< 1000ms`**, **Dropped Frames `< 5%`** e **Live-Edge `< 350ms`**. |
| **TDD-03.7** | S5 | `Playwright` | **Dado** tela cheia (`05`) ativada, **quando** passam `3s` sem interação, **então** o HUD oculta automaticamente; **quando** o usuário toca/move o ponteiro, **então** o HUD reaparece sem layout shift (`CLS <= 0.001`). |

---

### PRD-04 — Hub Multi-Câmeras & Onboarding Zero-Código (07 / 07A / 07B)

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-04.1** | S4 | `unittest` | **Dado** `TUTK_PLUGIN_ENABLED=false`, **quando** o bridge Python inicializa e recebe provisionamento de câmera RTSP/ONVIF, **então** sobe sem importar nenhuma biblioteca `.so` proprietária e registra o stream no `go2rtc`. |
| **TDD-04.2** | S4 | `unittest` | **Dado** presets de marcas (`tapo`, `intelbras`, `hikvision`, `dahua`, `reolink`) com IP e credenciais, **quando** o gerador constrói a URI de stream, **então** produz a URI esperada para cada fabricante e nunca expõe a senha em logs/respostas. |
| **TDD-04.3** | S3 | `xUnit` | **Dado** `AesGcmCredentialProtector` com segredo de configuração, **quando** cifra e decifra credenciais de câmera, **então** recupera o valor original, gera nonces distintos a cada cifragem e falha ao decifrar ciphertext adulterado. |
| **TDD-04.4** | S3 | `xUnit` | **Dado** `POST /api/v1/cameras` com nome `"Garagem"`, protocolo `"tapo"` e senha `"segredo123"`, **quando** seguido de `GET /api/v1/cameras`, **então** a câmera aparece com `slug: "Garagem"`, `id` gerado e **nenhum** campo contendo `"segredo123"`. |
| **TDD-04.5** | S3 | `xUnit` | **Dado** câmera cadastrada, **quando** `DELETE /api/v1/cameras/{id}` é chamado, **então** retorna `200`, remove a câmera do `GET /api/v1/cameras` e solicita desprovisionamento no bridge. |
| **TDD-04.6** | S2 | `Vitest` | **Dado** usuário em `/cameras/add` (`07`), **quando** seleciona câmera descoberta, escolhe chip `"Garagem"`, digita senha e clica em `Conectar câmera`, **então** transita para `07A` (3 passos humanos) → `07B` (*"Garagem pronta!"*); **quando** validação falha, **então** retorna para `07` com mensagem acionável (*"Tentar de novo"*). |
| **TDD-04.7** | S5 | `Playwright` | **Dado** usuário autenticado em `/live` (`1440×900` e `430×932`), **quando** clica na pílula `+ Adicionar` → completa fluxo `07 → 07A → 07B` → clica em `Ver ao vivo`, **então** a nova `Camera Pill` `"Garagem"` aparece selecionada em `/live`, sem termos técnicos (`RTSP`, `ONVIF`, `TUTK`) nas telas de onboarding e `CLS <= 0.001`. |

---

### PRD-05 — Histórico (04), Detalhe do Alerta de Pet (09) & Exportação Nativa

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-05.1** | S4 & S2 | `unittest` + `Vitest` | **Dado** câmera `"Câmera apto 203"`, contexto `"Pet"`, data `2026-12-26T17:04:00` e extensão `"jpg"`, **quando** formatado em Python (`format_media_filename`) e TypeScript (`formatMediaFilename`), **então** ambos retornam literalmente `"Camera_apto_203_Pet_2026-12-26_17-04.jpg"`. |
| **TDD-05.2** | S4 & S2 | `unittest` + `Vitest` | **Dado** câmera com acentos, símbolos inválidos (`"Câmera: Área/Externa* Muito Longa Além do Limite"`) e contexto `"Foto"`, **quando** formatado, **então** o `CameraSlug` não contém acentos nem `/\:*?"<>|`, tem `<= 32` caracteres e produz saída idêntica em Python e TypeScript. |
| **TDD-05.3** | S3 | `xUnit` | **Dado** webhook `POST /internal/webhooks/ai-event` com `labels: ["pet"]`, `petKind: "cachorro"` e snapshot JPEG, **quando** processado pela API `.NET 9`, **então** persiste o evento acessível em `GET /api/v1/events/{id}` com `snapshotUrl` válido e dispara `IWebPushDispatcher` com `image` preenchido e `url: "/history/{id}"`. |
| **TDD-05.4** | S2 | `Vitest` | **Dado** `DeviceMediaExportService` em ambiente iOS (`navigator.canShare({ files }) === true`), **quando** `exportMedia()` é chamado, **então** invoca `navigator.share` com arquivo nomeado pelo padrão compacto; em Desktop (`showSaveFilePicker` presente), invoca `showSaveFilePicker({ suggestedName })`; sem ambos, executa download via `<a download>`. |
| **TDD-05.5** | S2 | `Vitest` | **Dado** `HistoryPageComponent` sem eventos, **quando** renderizado, **então** exibe empty state honesto (zero eventos mockados) com CTA de gravação/análise; **quando** há eventos de `pet` e `person` e o filtro **Pet** é ativado, **então** exibe apenas eventos de pet. |
| **TDD-05.6** | S5 | `Playwright` | **Dado** eventos de pet disponíveis em `/history` (`1440×900` e `430×932`), **quando** o usuário filtra por **Pet**, abre o alerta (`09`) e clica em `Salvar foto`, **então** vê badge da câmera, resumo humano, as 3 pílulas (`Salvar foto`, `Salvar vídeo`, `Enviar`), carrossel funcional, confirmação de salvamento e `CLS <= 0.001`. |

---

### PRD-06 — Configuração Geral & Família (08)

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-06.1** | S3 | `xUnit` | **Dado** admin autenticado (`eduardo@familia.local`), **quando** envia `POST /api/v1/family` com `maria@familia.local`, **então** `maria@familia.local` passa a receber `200` em `GET /api/v1/auth/me`; **quando** um membro não-admin tenta chamar `POST /api/v1/family`, **então** recebe `403`. |
| **TDD-06.2** | S3 | `xUnit` | **Dado** admin autenticado, **quando** tenta remover o próprio e-mail em `DELETE /api/v1/family/{proprioEmail}`, **então** recebe `HTTP 400 Bad Request` e permanece autorizado. |
| **TDD-06.3** | S3 | `xUnit` | **Dado** `PATCH /api/v1/preferences` com `{ alertPets: true, showPetPhotoInPush: true, autoSaveToDevice: true }`, **quando** seguido de `GET /api/v1/preferences`, **então** retorna os mesmos valores persistidos. |
| **TDD-06.4** | S2 | `Vitest` | **Dado** `SettingsPageComponent` listando uma câmera PTZ e uma fixa, **quando** renderizado, **então** exibe `"Gira 360°"` e `"Fixa"` respectivamente; **quando** o usuário clica em `Remover`, **então** abre `<dialog>` de confirmação e só chama `DELETE` após confirmar. |
| **TDD-06.5** | S5 | `Playwright` | **Dado** usuário em `/settings` (`1440×900` e `430×932`), **quando** alterna *Avisar sobre pets*, testa o FAB `+` (navega para `/cameras/add`), cancela uma remoção de câmera e clica em `Sair`, **então** volta para `/login`, sem botões placeholder, com alvos `>= 44px` e `CLS <= 0.001`. |

---

### PRD-07 — Migração Cloud Real (Firebase Auth, Firestore, GCS, Web Push VAPID)

| ID | Seam | Runner | Cenário (Dado / Quando / Então) |
| --- | --- | --- | --- |
| **TDD-07.1** | S7 (`xUnit`) | `xUnit` | **Dado** `FirebaseJwtAuthVerifier` com chave JWKS de teste, **quando** recebe JWT RS256 expirado ou com assinatura inválida, **então** retorna `401`; **quando** assinatura é válida mas e-mail não existe em `family_members`, **então** retorna `403`; **quando** válido e autorizado, **então** retorna `200`. |
| **TDD-07.2** | S7 (`xUnit`) | `xUnit` | **Dado** `ASPNETCORE_ENVIRONMENT=Production` com `AUTH_DEV_BYPASS=true`, **quando** a API inicializa, **então** ignora/falha fail-closed e nunca permite bypass de autenticação em produção. |
| **TDD-07.3** | S7 (`xUnit`) | `xUnit` | **Dado** `FirestoreMotoCamStore` conectado ao Firestore Emulator, **quando** salva câmera, preset, evento e assinatura push e instancia um novo store, **então** todos os registros permanecem íntegros após reinício. |
| **TDD-07.4** | S7 (`xUnit`) | `xUnit` | **Dado** `GcsMediaAssetStore`, **quando** grava snapshot de pet para `cameraId="cam-1"`, `eventId="evt-9"`, **então** o caminho do objeto é exatamente `"events/cam-1/evt-9.jpg"` e retorna URL assinada válida (ou proxy autenticado). |
| **TDD-07.5** | S7 (`Vitest`) | `Vitest` | **Dado** o Service Worker recebendo evento `push` com `{ title, body, image, data: { url: "/history/evt-9" } }`, **quando** processado, **então** chama `showNotification` preservando `image` e, ao receber `notificationclick`, foca/abre `/history/evt-9`. |
| **TDD-07.6** | S5 & S6 | `Playwright` | **Dado** ambiente integrado com emuladores Firebase/Firestore/GCS, **quando** executa a suíte completa de regressão + performance em `1440×900` e `430×932`, **então** 100% dos fluxos (`00` → `06` → `01/03/05` → `07/07A/07B` → `04/09` → `08`), `CLS <= 0.001` e todos os budgets de mídia passam. |
