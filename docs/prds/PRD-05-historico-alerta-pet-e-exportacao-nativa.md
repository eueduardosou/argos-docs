# PRD-05 — Fluxo Histórico (04), Detalhe do Alerta de Pet (09) & Exportação Nativa no Dispositivo

> **Etapa:** 5 de 7  
> **Dependências:** PRD-01 (DS Claro), PRD-02 (Auth), PRD-03 (Ao Vivo), PRD-04 (Multi-Câmeras)  
> **Referências Figma:**  
> - `04 · Histórico / Desktop` (`14:575`) & `iPhone` (`14:663`)  
> - `09 · Detalhe do Alerta de Pet (Bucket) / iPhone 15 Pro Max` (`44:112`) + versão responsiva Web  
> **ADRs:** `ADR-004`, `ADR-010`, `ADR-011` · **Docs:** `docs/08`, `docs/15`, `docs/16`

---

## 1. Objetivo

Entregar o fluxo completo de **Histórico de Alertas (`04`)**, **Visualizador de Detalhe do Alerta de Pet (`09`)** com foto imutável e carrossel de miniaturas, e o **salvamento nativo de fotos e vídeos no dispositivo** (`DeviceMediaExportService` via Web Share API no iOS / File System Access API no Desktop) usando **nomenclatura compacta user-friendly** compartilhada entre Python e TypeScript.

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Nomenclatura Compacta User-Friendly (`ADR-011` — Python + TypeScript):**
   - Função determinística idêntica nas duas linguagens:
     `{CameraSlug}_{Contexto}_{YYYY-MM-DD}_{HH}-{MM}.{ext}`
   - Exemplos:
     - `Camera_Sala_Pet_2026-12-26_17-04.jpg` / `.mp4`
     - `Camera_Sala_Foto_2026-12-26_17-04.jpg`
     - `Camera_Sala_Manual_2026-12-26_17-04.mp4`
   - Normalização de `CameraSlug`: remover acentos (`NFD`), substituir espaços/pontuação por `_`, remover caracteres inválidos (`/\:*?"<>|`), colapsar múltiplos `_`, truncar em 32 caracteres.
2. **Tela `04 · Histórico` (Rota `/history`):**
   - Filtros por tipo (**Todos**, **Pessoa**, **Pet**) e por câmera (quando houver >1 câmera).
   - Cards de alerta em Modo Claro (`Elevation / Card Tactile`) exibindo: miniatura real da foto do alerta, badge de tipo (**Pet** / **Pessoa**), nome da câmera, horário legível e resumo humano em 1 frase (*"Cachorro visto perto da janela olhando a rua."*).
   - Seção de **Gravações recentes** com player real, exclusão e botão de exportação nativa com nome amigável.
   - Empty state honesto (zero mocks!) com CTA **"Gravar clipe (15 s)"** ou **"Analisar agora"**.
3. **Tela `09 · Detalhe do Alerta de Pet` (Rota `/history/:eventId`):**
   - Visualizador limpo inspirado no Riff 5 (`44:112`):
     - Imagem/vídeo em destaque com badge flutuante *Glass* (`Câmera apto 203 · HD`) e botão voltar.
     - **3 pílulas flutuantes *Glass / Floating Pill*** sobre/abaixo da mídia: **`Salvar foto`**, **`Salvar vídeo`** (quando houver clipe) e **`Enviar`**.
     - Carrossel horizontal de miniaturas dos alertas adjacentes para navegar sem sair da tela.
     - Resumo humano do alerta + horário + tipo de pet (`cachorro`, `gato`, `pet`).
4. **Serviço `DeviceMediaExportService` (Exportação Nativa Híbrida):**
   - **iOS / Safari PWA (`navigator.canShare({ files })`):** aciona **Web Share API (`navigator.share({ files, title })`)** permitindo *"Salvar Imagem"* / *"Salvar Vídeo"* direto na Fototeca do iPhone.
   - **Desktop (`showSaveFilePicker`):** abre seletor nativo do sistema sugerindo o nome compacto (`suggestedName`).
   - **Fallback universal:** download direto via `<a download="{friendlyName}">` com `Blob` + revogação de ObjectURL.
   - Conectar o mesmo serviço também aos botões **Foto** e **Gravar** da tela Ao Vivo (`PRD-03`).
5. **Backend `.NET 9` + Bridge Python — Snapshot Imutável & Porta `IMediaAssetStore`:**
   - Criar interface **`IMediaAssetStore`** no `.NET 9` com implementação **`LocalDiskMediaAssetStore`** (Etapa 5 — grava em `data/media/events/{cameraId}/{eventId}.jpg` e serve via `/api/v1/media/{cameraId}/{eventId}.jpg` autenticado). Na Etapa 7, `GcsMediaAssetStore` implementa a mesma porta usando Bucket GCS + Signed URLs.
   - Estender `AiEventDto` e `AiEventWebhook` com `cameraId`, `cameraName`, `petKind`, `snapshotPath`, `clipPath`, `clipFriendlyName`.
   - Adicionar `GET /api/v1/events/{eventId}` para deep-link do alerta e navegação do carrossel.
   - Em `services/tutk-bridge-python/dvr_ai_push.py`: parar de depender apenas de `latest_snapshot.jpg` sobrescrito; gerar snapshot imutável por evento (`{CameraSlug}_{Contexto}_{YYYY-MM-DD}_{HH}-{MM}.jpg`) e enviá-lo no webhook para a API `.NET 9`.

### Fora do Escopo
- Upload real para Bucket GCS com Signed URLs e envio real de Web Push VAPID (PRD-07 — nesta etapa o payload do push é registrado via `LoggingWebPushDispatcher` para validação em testes).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Criar | `apps/web-angular/src/app/media/media-filename.util.ts` | Função `formatMediaFilename()` (TypeScript) + testes unitários. |
| Criar | `apps/web-angular/src/app/media/device-media-export.service.ts` | Estratégia híbrida Web Share API / `showSaveFilePicker` / Blob download. |
| Criar | `apps/web-angular/src/app/pages/history/history-page.component.ts` e `.html` | Tela `04 · Histórico` em Modo Claro com filtros e lista real. |
| Criar | `apps/web-angular/src/app/pages/pet-alert-detail/pet-alert-detail-page.component.ts` e `.html` | Tela `09 · Detalhe do Alerta de Pet` com 3 pílulas flutuantes e carrossel. |
| Criar | `services/api-dotnet/Media/IMediaAssetStore.cs` | Porta `IMediaAssetStore` + `LocalDiskMediaAssetStore` + `IWebPushDispatcher` (`LoggingWebPushDispatcher`). |
| Editar | `services/api-dotnet/Contracts.cs`, `Store.cs`, `Program.cs` | Novo schema de `AiEventDto`, `GET /api/v1/events/{id}`, upload/serviço de snapshot imutável e registro de payload push com `image`. |
| Criar | `services/tutk-bridge-python/media_naming.py` | Função `format_media_filename()` (Python) com paridade 100% com TypeScript. |
| Editar | `services/tutk-bridge-python/dvr_ai_push.py` | Salvar snapshot imutável por evento e enviar no webhook de alerta de pet/pessoa. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 5)

1. **Paridade de Nomenclatura (Python `unittest` + Angular `Vitest`):**
   - Mesmos casos de teste (acentos, caracteres inválidos, nomes >32 chars, contextos `Pet`, `Foto`, `Manual`) produzem exatamente a mesma string em Python e TypeScript.
2. **Backend `.NET 9` (`dotnet test`):**
   - Webhook `/internal/webhooks/ai-event` persiste evento com `cameraId`, `petKind`, `snapshotUrl` e dispara `IWebPushDispatcher` com campo `image` preenchido e `url: "/history/{eventId}"`.
   - `GET /api/v1/events/{id}` retorna `200` com detalhes completos e `404` para ID inexistente.
3. **Frontend Unit (`npm test` — Vitest):**
   - `DeviceMediaExportService` escolhe `navigator.share` quando `canShare({ files })` é verdadeiro, `showSaveFilePicker` quando disponível no desktop, e fallback `<a download>` caso contrário, sempre usando o nome compacto.
   - `HistoryPageComponent` filtra por `Pet` / `Pessoa` / `Todos` e exibe empty state honesto quando vazio.
4. **E2E (`npm run test:e2e` — Desktop `1440×900` e iPhone 15 Pro Max `430×932`):**
   - Navegar para `/history` → filtrar por **Pet** → abrir um alerta → validar tela `09` (badge da câmera, resumo humano, 3 pílulas `Salvar foto`, `Salvar vídeo`, `Enviar`, carrossel) → clicar em `Salvar foto` e validar feedback de exportação.
   - **CLS `<= 0.001`**; alvos táteis `>= 44px`; zero termos técnicos (`GCS`, `Bucket`, `Signed URL`, `VAPID`) visíveis na tela.
