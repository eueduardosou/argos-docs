# 01 — Architecture Decision Records (ADRs)

ADRs (*Architecture Decision Records*) registram **o porquê** de cada escolha técnica, quais alternativas foram consideradas e quais trade-offs aceitamos. Isso serve tanto como guia de estudo quanto como memória viva do projeto.

---

## ADR-001: Angular 21 (Zoneless + Standalone + Signals) + CSS Moderno Nativo + Storybook
- **Status:** Aprovado
- **Contexto:** Precisamos de um PWA responsivo e instalável no iPhone com estética *Dark Glass* (nível Apple Home / UniFi Protect) e componentes bem estruturados, aproveitando o ecossistema moderno do Angular CLI `21.0.3` já instalado localmente.
- **Decisão:** Usar **Angular 21** com detecção de mudanças **Zoneless** (sem `zone.js`), Standalone Components, Signals / `httpResource()`, `@angular/pwa`, **CSS Moderno Nativo** (`@layer`, `oklch`, Nesting, Container Queries) para tokens semânticos e **Storybook** para desenvolver e testar o Design System isoladamente.
- **Alternativas descartadas:** Frontend em Python/HTML estático (difícil escalar UX e tipagem); Angular Material pronto (visual genérico, difícil atingir a estética *Dark Glass* limpa); Angular com `zone.js` legado.
- **Consequências:** Bundle menor, performance superior em atualizações de telemetria/vídeo, tipagem ponta a ponta (via OpenAPI) e manutenibilidade.

## ADR-002: Backend Híbrido — .NET 9 (Cloud Run) + Python (VM ARM64)
- **Status:** Aprovado
- **Contexto:** As bibliotecas nativas da câmera (`libTUTKGlobalAPIs.so`, `libIOTCAPIs.so`, `libAVAPIs.so`) são binários **Android ARM64 Bionic** que exigem sessão UDP persistente e `ffmpeg`/`go2rtc`. Já a lógica de negócio (Auth, Firestore, Push, Gemini, Alexa) se beneficia de tipagem forte e execução serverless.
- **Decisão:** Separar responsabilidades:
  - **`.NET 9` no Cloud Run:** API pública, autenticação, Firestore, Secret Manager, GCS, Gemini Vision, Web Push e contrato da Alexa.
  - **`Python` na VM ARM64 (`t2a-standard-1`):** microserviço fino dedicado apenas ao TUTK/AVAPI, ring-buffer de vídeo, `go2rtc` e inferência local YOLO/ONNX.
- **Alternativas descartadas:** Tudo em Python (usuário prefere .NET para backend principal); tudo em .NET dentro do container Termux (instalar SDK .NET no ambiente Bionic ARM64 adiciona atrito desnecessário).
- **Consequências:** Arquitetura limpa com fronteira explícita via contrato HTTP/OpenAPI entre `.NET` e `Python`.

## ADR-003: Cloud Firestore como Banco de Dados Principal
- **Status:** Aprovado
- **Contexto:** O backend `.NET` roda no **Cloud Run** (stateless, escala para zero). Precisamos persistir histórico de eventos de IA, nomes de presets PTZ, preferências e assinaturas Web Push com o menor custo possível.
- **Decisão:** Usar **Cloud Firestore (Native Mode)**.
- **Alternativas descartadas:**
  - **Cloud SQL (PostgreSQL):** custa ~US$ 8–12/mês contínuos sem free tier permanente.
  - **SQLite:** não persiste em Cloud Run (disco efêmero).
- **Consequências:** **US$ 0/mês** dentro do free tier permanente (1 GiB, 50k leituras/dia, 20k escritas/dia). Modelagem orientada a documentos simples.

## ADR-004: IA em 2 Camadas (YOLO/ONNX na VM + Gemini Flash no GCP) + Clipe 15s (Pré-buffer 5s)
- **Status:** Aprovado
- **Contexto:** Detecção de movimento pura gera muitos falsos positivos, e enviar todos os frames para a nuvem geraria custo alto. Gravação 24/7 no GCS também seria cara e desnecessária para 1 câmera.
- **Decisão:**
  1. **Camada 1 (Borda):** `YOLOv8n` em formato **ONNX** rodando na CPU ARM64 da VM filtra apenas `person` / `pet` (custo US$ 0).
  2. **Camada 2 (Nuvem):** Somente em eventos validados, a API `.NET` envia o snapshot ao **Gemini Flash** (Vertex AI / Google AI) para gerar descrição natural em português na notificação.
  3. **Gravação:** Ring-buffer circular de 5s em RAM + 10s pós-evento = clipe MP4 de 15s salvo no **GCS** (com política de lifecycle para apagar após 30 dias).
- **Consequências:** Experiência de câmera premium com custo de IA e storage na casa de centavos por mês.

## ADR-005: HTTPS Gratuito sem Domínio Próprio (Firebase Hosting + Cloud Run + DuckDNS/Caddy)
- **Status:** Aprovado
- **Contexto:** PWA no iPhone (Web Push) e Alexa exigem HTTPS com certificado válido, e o usuário ainda não comprou um domínio próprio.
- **Decisão:** Usar os domínios HTTPS gratuitos nativos do **Firebase Hosting** (`*.web.app`) e **Cloud Run** (`*.run.app`), e **DuckDNS + Caddy** (Let's Encrypt automático) na VM ARM64 para o tráfego de mídia (`go2rtc`).
- **Consequências:** Zero custo de domínio no início; migrar para domínio próprio no futuro exige apenas apontar DNS e alterar 1 variável de ambiente.

## ADR-006: Autenticação Pessoal / Família + GCP Secret Manager
- **Status:** Aprovado
- **Contexto:** O app será de uso pessoal/familiar. Credenciais da conta Motorola (`hellosecurity-DIY`) e chaves VAPID/JWT nunca devem ficar no código ou no frontend.
- **Decisão:** Autenticação de usuários via **Firebase Auth (Google Sign-In)** com allowlist de e-mails da família validada na API `.NET`. Credenciais Motorola e chaves privadas ficam exclusivamente no **GCP Secret Manager**.
- **Consequências:** Login em 1 toque no iPhone, segurança forte e custo **US$ 0/mês**.

## ADR-007: Escopo Modern-Only (Sem Retrocompatibilidade com iOS/Browsers Antigos)
- **Status:** Aprovado
- **Contexto:** Manter suporte a iOS e navegadores antigos exigiria empacotar e manter fallback HLS (alta latência de 3–8s) e polyfills legados.
- **Decisão:** Focar exclusivamente em navegadores e iOS modernos (WebRTC nativo, `ManagedMediaSource` / MSE sobre WSS e Web Push nativo). Remover fallback HLS, `zone.js` e polyfills legados do escopo.
- **Consequências:** Menos código para manter, menor superfície de bugs e latência consistentemente sub-segundo (`< 0.5s`).

## ADR-008: CSS Moderno Nativo (Zero Tailwind) + Mockups HTML/CSS Interativos antes do Angular 21
- **Status:** Aprovado
- **Contexto:** Precisávamos escolher entre Tailwind CSS v4 vs. CSS Moderno Nativo para estilização e entre Figma vs. Mockups HTML/CSS para validar o Design System *Dark Glass*.
- **Decisão:** Adotar **CSS Moderno Nativo (Zero Tailwind)** organizado em Cascade Layers (`@layer tokens, base, components, utilities;`), cores perceptuais `oklch()` com derivações `color-mix(in oklab, ...)`, CSS Nesting nativo, Container Queries (`@container`), animações de Top Layer (`<dialog>`, `[popover]`, `@starting-style`, `transition-behavior: allow-discrete`) e validar toda a experiência primeiro em um **Kit de Mockups HTML/CSS Interativos** (`docs/design-mockups/`) cujos arquivos `tokens.css` e `components.css` migram 1:1 para o Angular 21 + Storybook.
- **Alternativas descartadas:** Tailwind CSS v4 (dependência extra de build, templates Angular poluídos com dezenas de classes utilitárias e abstração desnecessária para um Design System autoral em navegadores modernos); Figma primeiro (não permite testar de verdade micro-interações físicas como `clip-path` de 700ms nos presets, *drag-to-dismiss* com velocidade, foco nativo do `<dialog>` nem stream real do `go2rtc`).
- **Consequências:** Zero dependências de CSS, templates Angular limpos e semânticos, fidelidade de 100% entre protótipo e código final, e excelente material de estudo da plataforma Web moderna.

## ADR-009: Autenticação Exclusiva Google & Apple ID via Firebase Auth + Allowlist Familiar
- **Status:** Aprovado
- **Contexto:** O PWA hoje depende de um `API_ACCESS_TOKEN` estático em `config.json`. Precisamos de autenticação real com **Google Sign-In** e **Sign in with Apple** como únicas opções, restringindo o acesso à família. O Sign in with Apple na Web exige Service ID ativo no Apple Developer Program.
- **Decisão:** Adotar **Firebase Authentication** no Angular 21 com **Google Sign-In ativo imediatamente** e **Sign in with Apple pronto sob feature-flag (`authAppleEnabled`)** para liberação instantânea assim que o Service ID da Apple for configurado. A API `.NET 9` valida o **Firebase ID Token (JWT RS256)** via JWKS oficial do Google e aplica uma **Allowlist de e-mails da família** (`ALLOWED_EMAILS` / coleção `family_members` no Firestore), bloqueando qualquer outra conta com `HTTP 403`.
- **Alternativas descartadas:** Token estático em `config.json` (inseguro e sem revogação por usuário); multi-tenant aberto (fora do escopo residencial); Auth0/Clerk (dependência e custo extra desnecessários já estando no ecossistema Firebase/GCP).
- **Consequências:** Login em 1 toque no iPhone/Desktop, zero senhas próprias para gerenciar, revogação instantânea por e-mail e custo **US$ 0/mês** no free tier do Firebase Auth.

## ADR-010: Notificações Rich Web Push de Pet/Pessoa com Snapshot Imutável no GCS + Cloud Firestore Real
- **Status:** Aprovado
- **Contexto:** Hoje o detector grava apenas um arquivo sobrescrito `latest_snapshot.jpg`, não envia imagem rica na notificação Web Push e a API `.NET 9` usa `InMemoryMotoCamStore` (perdendo histórico, presets e assinaturas push ao reiniciar).
- **Decisão:**
  1. Em toda detecção validada de **Pet** (`dog`/`cat`/`pet`) ou **Pessoa** (`person`), salvar um snapshot JPEG imutável no bucket **GCS** (`events/{cameraId}/{eventId}.jpg`) com regra de **lifecycle de 30 dias** e gerar **Signed URL** (ou endpoint autenticado com cache curto) para exibição imediata no PWA e no payload `image` da notificação **Web Push** (Service Worker `showNotification` com `image` e `data.url` abrindo o evento).
  2. Migrar `InMemoryMotoCamStore` para **Cloud Firestore** real (mantendo `InMemoryMotoCamStore` apenas como fallback para testes unitários/dev offline), persistindo `cameras`, `events`, `presets`, `push_subscriptions` e `family_members`.
- **Consequências:** Notificações ricas com a foto exata do pet no momento do alerta, histórico durável entre deploys no Cloud Run e custo próximo de zero dentro do Free Tier do Firestore + GCS.

## ADR-011: Salvamento Nativo no Dispositivo (Web Share + File System Access) e Nomenclatura Compacta User-Friendly
- **Status:** Aprovado
- **Contexto:** Hoje os clipes são salvos no servidor como `clip_20261226_170430.mp4` sem fluxo nativo para salvar fotos e vídeos diretamente no dispositivo onde o PWA está instalado.
- **Decisão:**
  1. Adotar um serviço `DeviceMediaExportService` com estratégia híbrida por plataforma: no **iOS/Safari PWA**, usar **Web Share API (`navigator.share({ files })`)** para permitir *"Salvar Vídeo"* / *"Salvar Imagem"* direto na Fototeca; no **Desktop (Chrome/Edge/Safari)**, usar **File System Access API (`showSaveFilePicker`)** com fallback transparente para download nativo (`<a download>` via `Blob`).
  2. Padronizar a nomenclatura compacta sem espaços (amigável para humanos e sistemas de arquivos): `{CameraSlug}_{Contexto}_{YYYY-MM-DD}_{HH}-{MM}.{ext}` (ex.: `Camera_Sala_Pet_2026-12-26_17-04.mp4` e `Camera_Sala_Foto_2026-12-26_17-04.jpg`).
- **Consequências:** Fotos e vídeos ficam acessíveis na galeria/pasta local do usuário sem depender do servidor, com nomes imediatamente legíveis e ordenáveis.

## ADR-012: Pipeline de Mídia Zero-Lag & Máximo FPS — WebRTC Prioritário, Bootstrap Desacoplado, Áudio Real e Transcode Sob Demanda
- **Status:** Aprovado
- **Contexto:** O player atual só usa MSE, aguarda `getStatus()` (5 IOCTLs TUTK sequenciais) antes de abrir o vídeo, e o `tutk_client.py` não encaminha a trilha de áudio (`avRecvAudioData`). Além disso, câmeras IP modernas de terceiros frequentemente enviam H.265/HEVC (não suportado em MSE/WebRTC de todos os browsers).
- **Decisão:**
  1. **WebRTC prioritário via `go2rtc` (`/api/ws` signaling) com fallback automático instantâneo para MSE (`ManagedMediaSource`/`MediaSource`)** em caso de ICE timeout ou restrição de rede.
  2. **Bootstrap desacoplado:** o player conecta ao stream de vídeo imediatamente usando a URL conhecida/em cache da câmera selecionada, sem bloquear esperando os IOCTLs de status/settings do hardware.
  3. **Áudio real no TUTK:** adicionar thread dedicada de leitura `avRecvAudioData` em `tutk_client.py` (decodificando G.711/PCM/ADPCM conforme `codec_id` real da câmera) e muxar vídeo (`-c:v copy`) + áudio (`-c:a aac` / `libopus`) no `go2rtc`, preservando zero-reencode no vídeo.
  4. **Transcode sob demanda para terceiros:** câmeras H.264 passam em **pass-through puro (`-c:v copy`)**; câmeras H.265/HEVC usam o transcode sob demanda do `go2rtc` apenas quando o cliente não suporta HEVC nativo.
- **Consequências:** Redução drástica do **TTFF** (*Time to First Frame*) em carregamentos e recarregamentos, áudio real sincronizado, máximo FPS suportado pelo hardware da câmera e compatibilidade universal no Hub.

## ADR-013: Hub de Segurança Multi-Câmeras (Onboarding Zero-Código) e Isolamento do Plugin TUTK
- **Status:** Aprovado
- **Contexto:** Hoje `server.py`, `go2rtc.yaml` e `Program.cs` são hardcoded para uma única câmera (`mdy2500`). Queremos transformar o app em um **Hub de Segurança** capaz de adicionar novas câmeras diretamente pela UI usando protocolos abertos de mercado, sem depender de libs proprietárias para câmeras padrão.
- **Decisão:**
  1. Transformar o registro de câmeras em entidades dinâmicas no **Firestore** (`cameras/{cameraId}`), com segredos/senhas criptografados em repouso (envelope AES-GCM com chave no Secret Manager).
  2. Provisionar streams dinamicamente via **API REST do `go2rtc`** (`PUT /api/streams?name={id}&src={uri}`), suportando nativamente **RTSP, ONVIF (com descoberta WS-Discovery na LAN), Tapo/TP-Link, Intelbras, Hikvision, Dahua, Reolink, HTTP/MJPEG e WebRTC** — **100% livre de binários proprietários**.
  3. Refatorar o adaptador TUTK (`.so` ARM64) para um **plugin multi-instância opcional e isolado** (`TutkManager`), acionado **apenas** para câmeras do tipo `tutk_motorola` (com onboarding no app via login VSaaS ou UID + senha).
  4. Disponibilizar um **Wizard de Adição de Câmera** em 3 abas no PWA (Motorola/TUTK, RTSP/ONVIF com auto-discovery e teste ao vivo, Presets de Marcas) com validação de stream antes de salvar.
- **Consequências:** O núcleo do Hub roda 100% open-source e portável (x86_64 ou ARM64); o container Bionic/TUTK só é necessário se houver câmera Motorola/VTech sem RTSP cadastrada.

## ADR-014: Independência de Bibliotecas Proprietárias e Suíte de Testes de Performance de Mídia
- **Status:** Aprovado
- **Contexto:** Precisamos mapear com rigor o que ainda depende de binários proprietários e garantir — com provas automatizadas — que cada otimização de vídeo/áudio realmente melhora TTFF, reload, FPS e estabilidade.
- **Decisão:**
  1. Manter o núcleo (PWA, API .NET, Firestore, GCS, `go2rtc`, ONVIF/RTSP/Tapo/etc.) **100% livre de bibliotecas proprietárias**. Para a Motorola MDY2500 (firmware `2.0.7.9`, 0 portas TCP abertas, protocolo UDP Kalay criptografado com License Key VTech), manter o adaptador TUTK estritamente atrás da fronteira ACL como plugin opcional — documentando formalmente a análise de viabilidade de substituição.
  2. Implementar uma **suíte automatizada de testes de mídia e performance**:
     - **Backend Python (`pytest`):** testes de bitstream H.264/áudio, benchmark de latência de pipe/keyframe, nomenclatura, GCS snapshot upload e gerenciamento multi-câmera.
     - **API .NET (`xUnit`):** testes de validação JWT/Allowlist, CRUD de câmeras/criptografia, contratos multi-câmera e webhook de pet com snapshot.
     - **Frontend & E2E Performance (`Vitest` + `Playwright`):** harness de benchmark medindo **TTFF** (*Time to First Frame*), tempo de **reload/reconexão**, **FPS efetivo** (`getVideoPlaybackQuality()`), **frames dropados** e **latência live-edge**, com limiares (budgets) verificáveis em CI.
- **Consequências:** Regressões de lag, queda de FPS ou falhas de reconexão são detectadas automaticamente com métricas objetivas.
