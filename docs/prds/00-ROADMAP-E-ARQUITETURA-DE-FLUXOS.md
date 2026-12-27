# 00 — Roadmap Mestre & Arquitetura de Fluxos — Argos v4

> **Produto:** Argos (*"Sua casa sob olhar atento."*) — ex-MotoCam Studio  
> **Figma Oficial:** [MotoCam Studio — Security Hub v4 (`9vTkX4tzI4YGUvLq85iVKz`)](https://www.figma.com/design/9vTkX4tzI4YGUvLq85iVKz)  
> **Referências:** `docs/01-adrs.md` (`ADR-001` a `ADR-014`), `docs/08-linguagem-ubiqua-e-heuristicas.md`, `docs/15-domain-model-v4-security-hub-auth-media.md`, `docs/16-figma-light-mode-ux-spec-and-evals.md`, [01-CENARIOS-DE-TESTE-TDD.md](./01-CENARIOS-DE-TESTE-TDD.md)  
> **Estratégia de Entrega:** Local-First com **Ports & Adapters** nas Etapas 1–6 (UI completa + API `.NET 9` em memória + mídia/storage local para validação visual, funcional e E2E 100% offline) → Migração Cloud Real dedicada na Etapa 7 (Firebase Auth, Cloud Firestore, GCS + Signed URLs, Web Push VAPID).

---

## 1. Decisões Consolidadas de Escopo (v4.0 vs. v4.1)

| Decisão | Definição Oficial (v4.0) |
| --- | --- |
| **Tema padrão** | **Modo Claro (`Semantic / Color · Light`)** — Apple HIG + Radix Colors (WCAG AA/AAA). Modo escuro mantido como reserva (`data-theme="dark"`). |
| **Viewports obrigatórios** | Paridade total **iPhone 15 Pro Max (`430×932`)** + **Web (`1440×900`)** em todos os fluxos e testes E2E. |
| **Variante de Controles** | **`03 · Controles A`** (barra de ações redondas + Posições salvas + PTZ). `03B` descartada. |
| **Modo Grade (`02 · Grade`)** | **Fora de v4.0** — adiado para **v4.1** para priorizar estabilidade do player zero-lag e onboarding multi-câmeras. |
| **Persistência e Auth nas Etapas 1–6** | Contratos reais atrás de interfaces (`IMotoCamStore`, `IMediaBucketStore`, `IAuthSessionProvider`, `IFamilyAuthVerifier`) rodando com implementações locais em memória/disco para testes determinísticos; troca limpa para **Firebase Auth + Firestore + GCS** na **Etapa 7**. |
| **Economia verbal & Linguagem ubíqua** | Zero siglas técnicas (`RTSP`, `MSE`, `TUTK`, `FPS`, `P2P`, `ONVIF`) em telas voltadas ao usuário; zero cards aninhados em telas iniciais (`00`, `06`, `06B`, `07`, `07A`, `07B`). |

---

## 2. Mapa de Etapas, Fluxos e PRDs

```mermaid
flowchart LR
    P1["PRD-01\nDS Claro (Argos)\n& Roteamento"] --> P2["PRD-02\nChegada (00) &\nLogin Familiar (06/06B)"]
    P2 --> P3["PRD-03\nAo Vivo Zero-Lag,\nControles A & Tela Cheia\n(01/03/05)"]
    P3 --> P4["PRD-04\nHub Multi-Câmeras &\nOnboarding (07/07A/07B)"]
    P4 --> P5["PRD-05\nHistórico, Pet Detail (04/09)\n& Exportação Nativa"]
    P5 --> P6["PRD-06\nConfiguração Geral &\nFamília (08)"]
    P6 --> P7["PRD-07\nMigração Cloud Real\n(Firebase, Firestore, GCS, Push)"]
```

| Etapa | PRD | Fluxo / Telas Figma (`05 · Protótipos`) | Camadas Impactadas | Gate Principal de Verificação |
| --- | --- | --- | --- | --- |
| **1** | [PRD-01](./PRD-01-design-system-claro-argos-e-roteamento.md) | `02 · Padrões`, `03 · Componentes` (`App Icon · Argos`, `Social Login Button`, `Camera Pill`, `Status Badge`, `Button`, `Toggle Switch`, `PTZ`, `Posições`) | `libs/design-system`, `apps/web-angular` (rotas + shell) | Build DS + Storybook + Vitest + contraste AA/AAA + CLS `0.000` |
| **2** | [PRD-02](./PRD-02-chegada-e-acesso-familiar.md) | `00 · Chegada` (`53:93` / `53:130`), `06 · Login` (`37:80` / `37:108`), `06B · Acesso recusado` (`43:142`) | `apps/web-angular`, `services/api-dotnet` (auth adapter local + allowlist) | Auth Guard + fluxos autorizado/recusado (`401`/`403`/`200`) + E2E Web/iPhone |
| **3** | [PRD-03](./PRD-03-ao-vivo-zero-lag-controles-e-tela-cheia.md) | `01 · Dispositivos` (`4:17` / `4:112`), `03 · Controles A` (`14:399` / `14:44`), `05 · Tela cheia` (`14:855` / `14:838`) | `libs/design-system` (`mc-video-stage`), `apps/web-angular`, `services/tutk-bridge-python` (áudio + pipe), `services/api-dotnet` | **Performance Suite Playwright** (TTFF `< 1500ms`, reload `< 1000ms`, drops `< 5%`, live-edge `< 350ms`) + áudio real |
| **4** | [PRD-04](./PRD-04-hub-multi-cameras-e-onboarding.md) | `07 · Adicionar Câmera` (`37:130` / `37:217`), `07A · Sincronizando` (`49:93` / `49:121`), `07B · Conectada` (`49:153` / `49:168`) | `apps/web-angular`, `services/api-dotnet` (CRUD câmeras + AES-GCM), `services/tutk-bridge-python` (`go2rtc` REST + ONVIF + plugin TUTK opcional) | CRUD multi-câmera + descoberta LAN + wizard completo (3 passos + erro + sucesso) |
| **5** | [PRD-05](./PRD-05-historico-alerta-pet-e-exportacao-nativa.md) | `04 · Histórico` (`14:575` / `14:663`), `09 · Detalhe do Alerta de Pet` (`44:112`) | `apps/web-angular` (`DeviceMediaExportService`), `services/api-dotnet` (eventos + snapshot store), `services/tutk-bridge-python` (nomenclatura + snapshot imutável) | Nomenclatura compacta Python+TS + viewer de pet + Web Share / File Picker + filtro |
| **6** | [PRD-06](./PRD-06-configuracao-geral-e-familia.md) | `08 · Configuração Geral` (`37:277` / `37:367`) | `apps/web-angular`, `services/api-dotnet` (preferências, câmeras, família, remoção) | Listas agrupadas Apple HIG + remoção com confirmação + FAB `+` + navegação flutuante |
| **7** | [PRD-07](./PRD-07-migracao-cloud-firebase-firestore-gcs.md) | Infra & Adapters Cloud (sem mudança visual de layout) | `apps/web-angular` (Firebase SDK), `services/api-dotnet` (JWT RS256 JWKS, Firestore, GCS Signed URLs, Web Push VAPID), `services/tutk-bridge-python` (GCS upload), `infra/` | Integração real Firebase Auth + Firestore + GCS Lifecycle 30d + Rich Push com foto + Gate de Produção |

---

## 3. Arquitetura de Portas e Adaptadores (Garantia de Zero Retrabalho na Etapa 7)

Para que as **Etapas 1 a 6** validem 100% da UX e das regras de negócio localmente sem precisar refatorar código na **Etapa 7**, todas as integrações externas ficam atrás de fronteiras explícitas:

| Fronteira (Port) | Implementação Etapas 1–6 (Local / Testes) | Implementação Etapa 7 (Cloud Real) |
| --- | --- | --- |
| **Angular `AuthProvider`** | `LocalDevAuthProvider` (simula Google/Apple com perfis `authorized` e `denied`) | `FirebaseAuthProvider` (`signInWithPopup` / `signInWithRedirect` Google + Apple feature-flag) |
| **`.NET 9` `IFamilyAuthVerifier`** | `LocalBearerAuthVerifier` (valida tokens de teste + lista de e-mails local) | `FirebaseJwtAuthVerifier` (valida JWT RS256 via JWKS oficial Google + allowlist Firestore) |
| **`.NET 9` `IMotoCamStore`** | `InMemoryMotoCamStore` (estendido para `cameras`, `events`, `presets`, `push_subscriptions`, `family_members`) | `FirestoreMotoCamStore` (Cloud Firestore Native Mode) |
| **`.NET 9` `IMediaAssetStore`** | `LocalDiskMediaAssetStore` (salva/serve snapshots e clipes de `data/media/`) | `GcsMediaAssetStore` (Bucket GCS `events/{cameraId}/{eventId}.jpg` + Signed URLs + Lifecycle 30d) |
| **`.NET 9` `IWebPushDispatcher`** | `LoggingWebPushDispatcher` (registra payload para inspeção em testes) | `VapidWebPushDispatcher` (envio real com `image`, `title`, `body` e `data.url`) |
| **Python `CameraAdapter`** | `Go2RtcProvisioner` + `TutkPlugin` opcional (`TUTK_PLUGIN_ENABLED=true|false`) | Mesmo código — já pronto para produção na VM ARM64 |

---

## 4. Gate Obrigatório de Testes em Cada Etapa

Nenhuma etapa é considerada **concluída** até passar por **todos** os checks aplicáveis abaixo (e atualizar `verify.md`):

1. **Build & Tipagem:** `npm run build` (`design-system` + `web-angular`, zero erros/warnings críticos) e `dotnet build services/api-dotnet`.
2. **Testes Unitários:**
   - Frontend: `npm test` (Vitest 4 + jsdom) cobrindo novos componentes, serviços, guards e helpers.
   - Backend `.NET`: `dotnet test services/api-dotnet.Tests/MotoCam.Api.Tests.csproj` (xUnit + `WebApplicationFactory`).
   - Bridge Python: `python3 -m unittest discover -s services/tutk-bridge-python/tests -v` (ou `pytest`).
3. **Testes E2E & Regressão Visual/Layout (`Playwright`):**
   - Executados nos **2 viewports obrigatórios**: Desktop `1440×900` e iPhone 15 Pro Max `430×932`.
   - **CLS `<= 0.001`** sob Slow 4G com cache desabilitado.
   - **Acessibilidade:** alvos táteis `>= 44px`, foco por teclado, zero termos técnicos proibidos (`docs/08`).
4. **Gate de Qualidade Visual (Figma Parity):** comparação contra os frames da etapa na página `05 · Protótipos` (zero cards aninhados onde proibido, tokens `Light` padrão, economia verbal).

---

## 5. Backlog Pós-v4.0 (v4.1+)
- **`02 · Grade` (Visualização Multi-Câmera simultânea):** grid responsivo 2×2 (Desktop) / 1×N empilhado (iPhone) com streams simultâneos em sub-stream de baixa banda e clique para expandir para `01 · Dispositivos`.
- **Sign in with Apple em Produção:** ativação da feature-flag `authAppleEnabled: true` após emissão do Service ID no Apple Developer Program.
