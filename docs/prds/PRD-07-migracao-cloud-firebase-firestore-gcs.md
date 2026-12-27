# PRD-07 — Migração Cloud Real (Firebase Auth, Cloud Firestore, GCS Bucket, Web Push VAPID & Gate de Produção)

> **Etapa:** 7 de 7 (Etapa Final de Produção)  
> **Dependências:** PRDs 01 a 06 validados e verdes localmente (todos os fluxos visuais, E2E e performance aprovados)  
> **ADRs:** `ADR-002`, `ADR-003`, `ADR-005`, `ADR-006`, `ADR-009`, `ADR-010`, `ADR-014` · **Docs:** `docs/05`, `docs/10`, `docs/15`, `verify.md`

---

## 1. Objetivo

Substituir os adaptadores locais (em memória/disco) das Etapas 1–6 pelas **implementações reais de nuvem** — **Firebase Authentication (Google + Apple feature-flag)**, **Cloud Firestore (Native Mode)**, **Google Cloud Storage (Bucket com Signed URLs + Lifecycle 30 dias)** e **Web Push VAPID rico com foto do pet** — sem alterar nenhum componente de UI ou fluxo já validado, concluindo o **Gate de Produção**.

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Firebase Authentication Real (`ADR-009`):**
   - **Frontend (`apps/web-angular`):**
     - Instalar `firebase` (modular v11+) e implementar `FirebaseAuthProvider` cumprindo exatamente a porta `AuthProviderPort` do PRD-02.
     - Google Sign-In ativo imediatamente (`GoogleAuthProvider`); Sign in with Apple (`OAuthProvider('apple.com')`) pronto sob feature-flag `authAppleEnabled` via `config.json`.
     - Renovação automática do ID Token (`getIdToken()`) no `authInterceptor`.
   - **Backend (`.NET 9`):**
     - Implementar `FirebaseJwtAuthVerifier` cumprindo `IFamilyAuthVerifier`: valida assinatura **JWT RS256** contra o JWKS oficial do Google (`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`), verifica `aud`, `iss`, `exp` e consulta `family_members/{email}` no Firestore (ou `ALLOWED_EMAILS` bootstrap) retornando `401` / `403` / `200`.
     - Desabilitar `AUTH_DEV_BYPASS` fora de `Development` (fail-closed obrigatório).
2. **Cloud Firestore Real (`ADR-003` / `ADR-010`):**
   - Implementar `FirestoreMotoCamStore` cumprindo `IMotoCamStore` com as 5 coleções oficiais (`docs/15`):
     - `cameras/{cameraId}` (com `encryptedConfig` AES-256-GCM)
     - `events/{eventId}`
     - `presets/{cameraId}_{slot}`
     - `push_subscriptions/{hash}`
     - `family_members/{email}` e `preferences/{email}`
   - Selecionado via variável de ambiente `STORAGE_PROVIDER=firestore` (mantendo `InMemoryMotoCamStore` apenas para `STORAGE_PROVIDER=memory` em testes unitários/offline).
3. **Google Cloud Storage + Signed URLs + Lifecycle 30 dias (`ADR-010`):**
   - Implementar `GcsMediaAssetStore` cumprindo `IMediaAssetStore`:
     - Armazena snapshots imutáveis em `events/{cameraId}/{eventId}.jpg` e clipes em `clips/{cameraId}/{friendlyName}`.
     - Gera **Signed URLs V4** de curta duração (ex.: 15 min) ou proxy autenticado com cache curto para exibição no PWA e no payload `image` do Web Push.
   - Em `infra/terraform/`: garantir regra de **Lifecycle 30 dias** no bucket GCS e permissões IAM mínimas (Cloud Run Service Account + VM ARM64 uploader).
   - Em `services/tutk-bridge-python/dvr_ai_push.py`: habilitar upload direto para GCS (ou via API `.NET` autenticada com `X-Bridge-Secret`) quando `GCS_BUCKET_NAME` estiver configurado.
4. **Rich Web Push Real (VAPID + Service Worker com Foto do Pet):**
   - Implementar `VapidWebPushDispatcher` no `.NET 9` enviando payload JSON `{ title, body, image, data: { url: "/history/{eventId}", eventId, cameraId } }` com chaves VAPID do GCP Secret Manager.
   - Atualizar Service Worker Angular (`ngsw` / custom push handler) para chamar `showNotification(title, { body, image, icon, badge, data })` e abrir `/history/{eventId}` no evento `notificationclick`.
5. **Infraestrutura, Observabilidade & Gate de Produção (`ADR-005`, `docs/10`):**
   - Atualizar `infra/terraform/` (Firestore, GCS Bucket + Lifecycle 30d, Secret Manager: `AES_MASTER_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `BRIDGE_INTERNAL_SECRET`, `ALEXA_SKILL_SECRET`, `FIREBASE_PROJECT_ID`).
   - Manter custos no Free Tier / centavos por mês (`docs/05`).
   - Executar checklist completo de produção antes de qualquer deploy (deploy só ocorre mediante aprovação explícita do usuário).

### Fora do Escopo
- Mudanças visuais nas telas `00` a `09` (já fechadas nos PRDs 01–06).
- Compra de domínio próprio (segue `ADR-005` com `*.web.app`, `*.run.app` e DuckDNS/Caddy).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Editar | `package.json` | Adicionar dependência `firebase` (modular). |
| Criar | `apps/web-angular/src/app/auth/firebase-auth.provider.ts` | Adaptador real Firebase Auth (Google + Apple feature-flag). |
| Criar | `apps/web-angular/src/sw-push.js` (e registro no `angular.json`) | Handler `push` (com `image`) e `notificationclick` (deep-link `/history/{eventId}`). |
| Editar | `services/api-dotnet/MotoCam.Api.csproj` | Adicionar pacotes `Google.Cloud.Firestore`, `Google.Cloud.Storage.V1`, `Microsoft.IdentityModel.Tokens`, `WebPush`. |
| Criar | `services/api-dotnet/Auth/FirebaseJwtAuthVerifier.cs` | Validação RS256 JWKS + allowlist Firestore. |
| Criar | `services/api-dotnet/Persistence/FirestoreMotoCamStore.cs` | Implementação real das coleções no Cloud Firestore. |
| Criar | `services/api-dotnet/Media/GcsMediaAssetStore.cs` | Upload/Signed URL V4 no bucket GCS. |
| Criar | `services/api-dotnet/Push/VapidWebPushDispatcher.cs` | Envio real de Web Push rico com `image`. |
| Editar | `services/api-dotnet/Program.cs` | Seleção de adaptadores via config (`AUTH_PROVIDER`, `STORAGE_PROVIDER`, `MEDIA_PROVIDER`, `PUSH_PROVIDER`) com fail-closed em produção. |
| Editar | `infra/terraform/*` | Provisionamento declarativo de Firestore, Bucket GCS (lifecycle 30d) e secrets. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 7 — Gate de Produção)

1. **Testes Unitários & Integração (100% verdes com emuladores/mocks de rede):**
   - `dotnet test`: `FirebaseJwtAuthVerifier` rejeita token expirado/assinatura inválida (`401`), rejeita e-mail fora do Firestore (`403`) e aceita token RS256 válido (`200`); `GcsMediaAssetStore` valida caminhos `events/{cameraId}/{eventId}.jpg`; `VapidWebPushDispatcher` monta payload com `image` e `data.url`.
   - `npm test`: `FirebaseAuthProvider` e handler do Service Worker validados.
   - `python3 -m unittest`: upload de snapshot de pet para GCS/API validado.
2. **Testes com Firebase/GCP Emulator Suite (ou ambiente staging):**
   - Login real Google → reinício do container `.NET 9` → câmeras, presets, eventos de pet e assinaturas push permanecem intactos no Firestore.
   - Detecção de pet gera snapshot no GCS, retorna Signed URL válida e dispara notificação Web Push exibindo a foto do pet; clique na notificação abre `/history/{eventId}`.
3. **Regressão Completa E2E + Performance (`npm run test:e2e`):**
   - Todos os fluxos (`00` → `06` → `01/03/05` → `07/07A/07B` → `04/09` → `08`) verdes em **Desktop `1440×900`** e **iPhone 15 Pro Max `430×932`**, com **CLS `<= 0.001`** e budgets de performance (`TTFF < 1500ms`, `Reload < 1000ms`, `Drops < 5%`, `Live-Edge < 350ms`).
4. **Atualização de `verify.md` & Aprovação:**
   - Registrar evidências de todas as 7 etapas em `verify.md` e aguardar aprovação explícita do usuário antes do deploy em produção.
