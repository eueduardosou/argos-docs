# PRD-06 — Fluxo Configuração Geral, Família & Preferências (08)

> **Etapa:** 6 de 7  
> **Dependências:** PRD-01 (DS Claro), PRD-02 (Auth), PRD-04 (Hub Multi-Câmeras), PRD-05 (Exportação & Alertas)  
> **Referências Figma:**  
> - `08 · Configuração Geral / Web` (`37:277`) & `iPhone 15 Pro Max` (`37:367`)  
> **ADRs:** `ADR-006`, `ADR-009`, `ADR-010`, `ADR-011`, `ADR-013` · **Docs:** `docs/08`, `docs/15`, `docs/16`

---

## 1. Objetivo

Entregar a tela **`08 · Configuração Geral`** no padrão **Apple HIG Grouped Lists (Modo Claro)** com linguagem 100% cotidiana — centralizando **Conta e família**, **Minhas câmeras** (com indicação *gira 360°* / *fixa*, renomear e remover com confirmação), **Avisos** (*Mostra a foto do pet no aviso*, alertas de pessoas/pets, sensibilidade de movimento), **Fotos e vídeos** (*Guarda direto neste aparelho*), tema Claro/Escuro (reserva), barra flutuante inferior e FAB **`+`**.

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Layout `08 · Configuração Geral` (Rota `/settings`):**
   - **iPhone 15 Pro Max (`430×932`):** listas agrupadas verticais Apple HIG com cabeçalhos curtos, interruptores grandes (`51×31px`), barra de navegação flutuante inferior + FAB `+` para adicionar câmera.
   - **Web (`1440×900`):** grid de 2 colunas equilibradas agrupando os blocos sem excesso de largura por linha.
2. **4 Seções Agrupadas Oficiais (Linguagem Cotidiana — `docs/08` e `docs/16`):**
   - **Conta e família:**
     - Conta logada (avatar/iniciais, nome, e-mail) + botão **`Sair`** (limpa sessão e volta para `/login`).
     - Gestão da família (para perfil `admin`): listar membros autorizados, adicionar novo e-mail familiar e remover membro (com proteção para não remover a própria conta admin).
   - **Minhas câmeras:**
     - Lista todas as câmeras cadastradas com subtítulo humano baseado em capabilities (*"Gira 360°"* quando `ptz: true` ou *"Fixa"* quando `ptz: false`), status (*Conectada* / *Sem conexão*), ação **Renomear** e ação destrutiva **`Remover`** em vermelho suave (`--status-danger`) exigindo diálogo de confirmação nativo (`<dialog>`).
     - CTA / FAB **`+ Adicionar câmera`** navegando diretamente para `/cameras/add` (`07`).
   - **Avisos:**
     - Interruptores grandes (`McSwitchRowComponent`):
       - **Avisos no celular** (ativa/desativa assinatura Web Push).
       - **Avisar sobre pets** (*"Mostra a foto do pet no aviso"*).
       - **Avisar sobre pessoas**.
     - Seletor segmentado **Sensibilidade de movimento** (*Desligada / Baixa / Média / Alta*).
   - **Fotos e vídeos & Aparência:**
     - **Salvar neste aparelho** (*"Guarda direto neste aparelho"* — preferência padrão de exportação automática ao tirar foto).
     - **Aparência:** Claro (padrão) / Escuro (reserva) via `McThemeService`.
     - Zero botões placeholder sem ação (regra `verify.md` — Zero Mocks).
3. **Backend `.NET 9` — Endpoints de Preferências & Família:**
   - `GET /api/v1/family` / `POST /api/v1/family` / `DELETE /api/v1/family/{email}` (restritos a `role == "admin"`, impedindo auto-remoção).
   - `GET /api/v1/preferences` e `PATCH /api/v1/preferences` (persistindo `alertPets`, `alertPeople`, `showPetPhotoInPush`, `autoSaveToDevice` no `IMotoCamStore`).

### Fora do Escopo
- Persistência em Cloud Firestore das preferências e da família (trocada de forma transparente no PRD-07 via `IMotoCamStore`).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Criar | `apps/web-angular/src/app/pages/settings/settings-page.component.ts` e `.html` | Tela `08 · Configuração Geral` completa (Web 2 colunas + iPhone listas agrupadas + `<dialog>` de confirmação de remoção + FAB `+`). |
| Criar | `apps/web-angular/src/app/settings/settings.service.ts` | Consumo de `/api/v1/preferences` e `/api/v1/family` com Signals. |
| Editar | `services/api-dotnet/Contracts.cs`, `Store.cs`, `Program.cs` | `UserPreferencesDto`, endpoints `/api/v1/preferences` e `/api/v1/family/**` com guarda de `admin`. |
| Editar | `services/api-dotnet.Tests/ApiTests.cs` | Testes de CRUD familiar, bloqueio de auto-remoção e persistência de preferências. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 6)

1. **Backend `.NET 9` (`dotnet test`):**
   - `POST /api/v1/family` adiciona membro e permite que ele passe no `IFamilyAuthVerifier`.
   - `DELETE /api/v1/family/{email}` bloqueia auto-remoção do próprio admin (`400`) e remove outros membros (`200`).
   - `PATCH /api/v1/preferences` persiste e retorna as preferências atualizadas.
2. **Frontend Unit (`npm test` — Vitest):**
   - Remoção de câmera exige confirmação no `<dialog>` antes de disparar `DELETE /api/v1/cameras/{id}`.
   - Botão **Sair** chama `AuthService.logout()` e navega para `/login`.
   - Interruptores de Avisos e Aparência refletem e persistem mudanças sem erro.
3. **E2E (`npm run test:e2e` — Desktop `1440×900` e iPhone 15 Pro Max `430×932`):**
   - Fluxo completo: navegar para `/settings` → alternar **Avisar sobre pets** → adicionar membro da família → clicar em `+ Adicionar câmera` (abre `/cameras/add`) → voltar → testar cancelamento e confirmação de remoção de câmera → clicar em `Sair` (volta para `/login`).
   - **CLS `<= 0.001`**; alvos táteis `>= 44px`; contraste AA/AAA; zero termos técnicos.
