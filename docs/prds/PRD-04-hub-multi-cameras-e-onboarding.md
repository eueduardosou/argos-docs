# PRD-04 — Fluxo Hub Multi-Câmeras & Onboarding Zero-Código (07 / 07A / 07B)

> **Etapa:** 4 de 7  
> **Dependências:** PRD-01 (DS Claro), PRD-02 (Auth), PRD-03 (Player Ao Vivo com `Camera Pill`)  
> **Referências Figma:**  
> - `07 · Adicionar Câmera / Web` (`37:130`) & `iPhone 15 Pro Max` (`37:217`)  
> - `07A · Sincronizando Dispositivo / Web` (`49:93`) & `iPhone 15 Pro Max` (`49:121`)  
> - `07B · Câmera Conectada (Sucesso) / Web` (`49:153`) & `iPhone 15 Pro Max` (`49:168`)  
> **ADRs:** `ADR-013`, `ADR-014` · **Docs:** `docs/06`, `docs/08`, `docs/15`, `docs/16`

---

## 1. Objetivo

Transformar o Argos de uma câmera hardcoded (`mdy2500`) em um **Hub de Segurança Multi-Câmeras 100% open-source** (`go2rtc` dinâmico), com **Wizard humano em 2 passos (`07`)** sem jargão técnico, tela animada de **Sincronização (`07A`)**, confirmação **Câmera Pronta (`07B`)**, criptografia **AES-256-GCM** de credenciais em repouso e isolamento completo do adaptador proprietário **TUTK (`.so`) como plugin opcional** (`TUTK_PLUGIN_ENABLED=true|false`).

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Tela `07 · Adicionar Câmera` (Rota `/cameras/add`):**
   - **Zero cards aninhados** — respira diretamente no canvas claro com separação por espaço e hairlines.
   - **Fluxo humano padrão (2 passos, zero siglas técnicas na superfície):**
     1. **Câmeras encontradas no Wi-Fi:** dispara busca na rede local (`POST /api/v1/cameras/discover` → WS-Discovery ONVIF + mDNS) e lista dispositivos encontrados em linguagem simples (ex.: *Intelbras iM4 C*, *TP-Link Tapo C210*, *Motorola MDY2500*).
     2. **Onde ela fica? + Senha da câmera:** campo de nome com chips rápidos (*Sala*, *Garagem*, *Entrada*, *Quarto*, *Quintal*) + campo de senha (ou usuário/senha se exigido) + CTA primário **`Conectar câmera`**.
   - **Opção avançada/manual discreta** (link *"Configurar manualmente"*): abre seletor limpo por **Tipo de câmera** (*Motorola*, *Marca conhecida* com presets Tapo/Intelbras/Hikvision/Dahua/Reolink, ou *Endereço da rede* para URI direta).
2. **Tela `07A · Sincronizando Dispositivo`:**
   - Sem cards internos e sem siglas técnicas: anéis concêntricos animados (radar óptico) + **3 passos humanos com check progressivo**:
     1. *Câmera encontrada no Wi-Fi*
     2. *Testando imagem e som* (probe real no `go2rtc` verificando vídeo/áudio)
     3. *Preparando avisos de pets*
   - Em caso de falha (senha errada, câmera inacessível), exibe mensagem clara com ação (**"Tentar de novo"** ou **"Voltar e revisar senha"**).
3. **Tela `07B · Câmera Conectada (Sucesso)`:**
   - Confirmação limpa sem cards aninhados: *"Garagem pronta! Imagem, som e avisos de pets já estão ativos."* + CTA primário **`Ver ao vivo`** (navega para `/live?camera={id}` selecionando a nova câmera automaticamente).
4. **Backend `.NET 9` — CRUD Multi-Câmeras & Criptografia AES-256-GCM:**
   - Modelo de domínio `CameraEntity`: `id`, `name`, `slug`, `protocol` (`rtsp | onvif | tapo | intelbras | hikvision | dahua | reolink | webrtc | tutk_motorola`), `streamName`, `encryptedConfig` (cifrado com `ICredentialProtector` usando AES-256-GCM + chave de configuração/Secret Manager), `capabilities` (`ptz`, `siren`, `nightVision`, `twoWayAudio`, `presets`), `createdAt`, `updatedAt`.
   - Novos endpoints em `/api/v1/cameras`:
     - `GET /api/v1/cameras` — lista câmeras (nunca retorna senhas/URIs descriptografadas).
     - `POST /api/v1/cameras/discover` — delega descoberta LAN ao bridge.
     - `POST /api/v1/cameras/validate` — testa conexão + provisionamento temporário + retorna `{ ok, hasAudio, capabilities, errorMessage }`.
     - `POST /api/v1/cameras` — persiste no `IMotoCamStore` (com `encryptedConfig`), provisiona no `go2rtc` e retorna `CameraDto`.
     - `PATCH /api/v1/cameras/{id}` e `DELETE /api/v1/cameras/{id}` — renomeia/remove câmera e desprovisiona do `go2rtc`.
   - Adaptar rotas de controle existentes (`/camera/status`, `/camera/ptz`, `/camera/settings`, `/camera/presets`, `/camera/siren`, `/camera/audio`, `/camera/talk`) para aceitar `cameraId` opcional (com fallback na câmera padrão para retrocompatibilidade).
5. **Bridge Python (`services/tutk-bridge-python`) — Hub Open-Source + Plugin TUTK Opcional:**
   - `Go2RtcProvisioner`: integra com API REST do `go2rtc` (`PUT /api/streams?name={id}&src={uri}`, `DELETE /api/streams?name={id}`, probe `/api/streams`) com suporte automático a pass-through H.264 e fallback sob demanda `#video=h264#audio=opus` para H.265.
   - `LanDiscoveryService`: descoberta ONVIF WS-Discovery (UDP `239.255.255.250:3702`) + presets de marcas conhecidas.
   - `TutkManager`: isola as `.so` proprietárias atrás de `TUTK_PLUGIN_ENABLED=true|false` — quando `false`, o bridge sobe **100% open-source** sem carregar nenhuma biblioteca proprietária.

### Fora do Escopo
- Visualização simultânea em grade `02 · Grade` (adiada para v4.1).
- Persistência em Cloud Firestore (PRD-07 — nesta etapa persiste em `InMemoryMotoCamStore`).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Criar | `apps/web-angular/src/app/pages/add-camera/add-camera-page.component.ts` e `.html` | Fluxo completo `07` (Descoberta + Nome/Chips + Senha + Manual) → `07A` (Radar + 3 passos) → `07B` (Sucesso + Ver ao vivo). |
| Criar | `apps/web-angular/src/app/cameras/camera-hub.service.ts` | Estado multi-câmera (`cameras`, `activeCameraId`, `discover`, `validate`, `create`, `remove`). |
| Criar | `services/api-dotnet/Security/AesGcmCredentialProtector.cs` | Criptografia/descriptografia AES-256-GCM autenticada (nonce aleatório + tag). |
| Editar | `services/api-dotnet/Contracts.cs`, `Store.cs`, `Program.cs`, `BridgeClient.cs` | Entidade `Camera`, endpoints `/api/v1/cameras/**` e roteamento multi-câmera. |
| Criar | `services/tutk-bridge-python/camera_hub.py` | `Go2RtcProvisioner`, `LanDiscoveryService` e presets de marcas (Tapo, Intelbras, Hikvision, Dahua, Reolink). |
| Editar | `services/tutk-bridge-python/server.py` | Flag `TUTK_PLUGIN_ENABLED`, `TutkManager` opcional e endpoints `/api/hub/discover`, `/api/hub/streams`. |
| Criar | `services/tutk-bridge-python/tests/test_camera_hub.py` | Testes de provisionamento `go2rtc`, geração de URI por marca e boot com `TUTK_PLUGIN_ENABLED=false`. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 4)

1. **Python (`unittest` / `pytest`):**
   - `server.py` inicializa e provisiona câmera RTSP/ONVIF com `TUTK_PLUGIN_ENABLED=false` (zero import de `.so` proprietárias).
   - Presets de marcas geram URIs válidas e mascaram senhas nos logs.
2. **Backend `.NET 9` (`dotnet test`):**
   - `AesGcmCredentialProtector` cifra/decifra corretamente e falha em payload adulterado.
   - `POST /api/v1/cameras` persiste câmera sem vazar senha no `GET /api/v1/cameras`.
   - `DELETE /api/v1/cameras/{id}` remove câmera do store e desprovisiona no bridge.
3. **Frontend Unit (`npm test` — Vitest):**
   - `AddCameraPageComponent` transita `07 → 07A → 07B`, trata erro de validação voltando para `07` com ação de recuperação, e atualiza a lista de `Camera Pill` em `/live`.
4. **E2E (`npm run test:e2e` — Desktop `1440×900` e iPhone 15 Pro Max `430×932`):**
   - Fluxo completo: `/live` → clique em `+ Adicionar` → escolhe câmera descoberta → seleciona chip *Garagem* → informa senha → `Conectar câmera` → vê os 3 passos de `07A` → vê `07B` (*"Garagem pronta!"*) → clique em `Ver ao vivo` → nova `Camera Pill` ativa em `/live`.
   - Zero cards aninhados e zero termos técnicos (`RTSP`, `ONVIF`, `TUTK`) nas telas `07`, `07A`, `07B`; **CLS `<= 0.001`**.
