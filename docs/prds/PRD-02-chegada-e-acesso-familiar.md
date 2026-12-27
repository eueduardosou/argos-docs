# PRD-02 — Fluxo de Chegada (00) & Acesso Familiar (06 / 06B)

> **Etapa:** 2 de 7  
> **Dependências:** PRD-01 (Design System Claro, `McAppIconComponent`, `McSocialLoginButtonComponent`, Roteamento)  
> **Referências Figma:**  
> - `00 · Chegada — Argos / Web` (`53:93`) & `iPhone 15 Pro Max` (`53:130`)  
> - `06 · Login — Argos / Web` (`37:80`) & `iPhone 15 Pro Max` (`37:108`)  
> - `06B · Login — Acesso recusado / iPhone 15 Pro Max` (`43:142`)  
> **ADRs:** `ADR-006`, `ADR-009` · **Docs:** `docs/08`, `docs/15`, `docs/16`

---

## 1. Objetivo

Implementar a entrada oficial do **Argos** — **Landing Page de Chegada (`00`)** e **Login Familiar Centrado (`06` / `06B`)** — com **zero cards aninhados**, economia verbal estrita, proteção de rotas via Auth Guard no Angular 21 e validação de sessão + allowlist familiar na API `.NET 9` através da porta `IFamilyAuthVerifier` (rodando em modo local determinístico nesta etapa e pronta para Firebase JWT RS256 na Etapa 7).

---

## 2. Escopo Funcional

### Dentro do Escopo
1. **Tela `00 · Chegada — Argos` (Rota `/`):**
   - Composição 100% centrada diretamente sobre o canvas claro (`#F3F4F6`) — **zero cards aninhados**.
   - Elementos obrigatórios:
     - `McAppIconComponent` (`size="lg"`, `88px`) centralizado em anéis ópticos concêntricos sutis.
     - Título **Argos** (`Plus Jakarta Sans Bold`) + **1 única frase curta**: *"Sua casa sob olhar atento."*
     - Janela de preview limpa com selo `Ao vivo` (sem jargões técnicos, sem parágrafos explicativos).
     - CTA primário **`Entrar →`** (altura `>= 48px`) com transição suave (`View Transitions` / CSS spring) para `/login`.
   - Se o usuário já possuir sessão familiar válida ativa, redireciona automaticamente para `/live`.
2. **Tela `06 · Login — Argos` (Rota `/login`):**
   - Composição 100% centralizada, sem cards aninhados, sobre o canvas claro:
     - `McAppIconComponent` (`size="md"`, `72px`).
     - Título **Acesso familiar** (zero parágrafos longos).
     - Instância **`McSocialLoginButtonComponent` (`brand="google"`)** — *"Continuar com Google"* (ativo).
     - Instância **`McSocialLoginButtonComponent` (`brand="apple"`)** — *"Continuar com Apple"* (controlado por feature-flag `authAppleEnabled`; quando `false`, exibe badge discreto *"Em breve"* e estado desabilitado acessível).
     - Link discreto *"Voltar"* para `/`.
3. **Estado `06B · Login — Acesso recusado`:**
   - Quando a API retorna `HTTP 403` (conta autenticada porém fora da allowlist familiar), exibir na mesma tela centrada **1 única pílula concisa** em vermelho suave: `● Conta fora da família autorizada`, acompanhada do botão **"Tentar outra conta"** (que limpa a sessão e reabre o login).
   - Sem blocos longos de texto, sem códigos HTTP ou termos técnicos (`JWT`, `403`, `allowlist`).
4. **Arquitetura de Auth (Ports & Adapters — Local-First):**
   - **Frontend (`apps/web-angular`):**
     - Interface/Token `AUTH_PROVIDER` com `LocalDevAuthProvider` (Etapas 2–6): oferece login instantâneo com conta familiar autorizada (ex.: `eduardo@familia.local`) e suporte a simular conta não autorizada (`visitante@externo.local`) via query/flag de teste para E2E.
     - `AuthService` (Signals: `user`, `status: 'unknown' | 'authenticated' | 'denied' | 'anonymous'`, `idToken`, `authAppleEnabled`).
     - `authGuard` protegendo `/live`, `/cameras/add`, `/history`, `/history/:eventId` e `/settings`.
     - `authInterceptor` anexando `Authorization: Bearer <token>` em todas as chamadas `/api/v1/**` e tratando `401` (redireciona `/login`) e `403` (ativa estado `06B`).
   - **Backend (`.NET 9` — `services/api-dotnet`):**
     - Interface `IFamilyAuthVerifier` (`VerifyAsync(string bearerToken)` → `AuthResult(Authorized | Unauthorized | Forbidden, Email, Role, Provider)`).
     - Implementação `LocalBearerAuthVerifier` (Etapas 2–6): valida tokens locais contra `ALLOWED_EMAILS` / `IMotoCamStore.IsFamilyMember(email)` retornando:
       - `401 Unauthorized` sem token ou token inválido;
       - `403 Forbidden` (`{ code: "family_access_denied" }`) para e-mail fora da allowlist;
       - `200 OK` + claims (`email`, `role`) para membro autorizado.
     - Novo endpoint `GET /api/v1/auth/me` retornando `{ email, name, provider, role, authAppleEnabled }`.
     - Extensão de `IMotoCamStore` com `GetFamilyMembers()`, `IsFamilyMember(email)`, `AddFamilyMember(...)`, `RemoveFamilyMember(...)`.

### Fora do Escopo
- Integração com SDK real do Firebase Auth e validação RS256 JWKS (reservado para **PRD-07**).

---

## 3. Plano de Implementação por Arquivo

| Ação | Arquivo | Descrição |
| --- | --- | --- |
| Criar | `apps/web-angular/src/app/auth/auth.models.ts` | Tipos `FamilyUser`, `AuthStatus`, porta `AuthProviderPort`. |
| Criar | `apps/web-angular/src/app/auth/local-dev-auth.provider.ts` | Adaptador local determinístico para Etapas 2–6. |
| Criar | `apps/web-angular/src/app/auth/auth.service.ts` | Estado reativo com Signals (`loginWithGoogle`, `loginWithApple`, `logout`, `refreshMe`). |
| Criar | `apps/web-angular/src/app/auth/auth.guard.ts` & `auth.interceptor.ts` | Proteção de rotas e injeção de Bearer token + tratamento `401/403`. |
| Criar | `apps/web-angular/src/app/pages/landing/landing-page.component.ts` | Tela `00 · Chegada — Argos` (Web + iPhone). |
| Criar | `apps/web-angular/src/app/pages/login/login-page.component.ts` | Telas `06 · Login` + `06B · Acesso recusado`. |
| Criar | `services/api-dotnet/Auth/IFamilyAuthVerifier.cs` | Porta de verificação + `LocalBearerAuthVerifier`. |
| Editar | `services/api-dotnet/Store.cs` & `Contracts.cs` | `FamilyMemberDto` e operações de allowlist em `IMotoCamStore`. |
| Editar | `services/api-dotnet/Program.cs` | Substituir filtro de token estático por `IFamilyAuthVerifier` + adicionar `GET /api/v1/auth/me`. |
| Editar | `services/api-dotnet.Tests/ApiTests.cs` | Testes `401`, `403`, `200` e `/api/v1/auth/me`. |

---

## 4. Critérios de Aceite & Gate de Testes (Etapa 2)

1. **Backend `.NET 9` (`dotnet test`):**
   - Requisição sem `Authorization` em `/api/v1/auth/me` ou `/api/v1/camera/status` → `401`.
   - Requisição com conta fora da allowlist → `403` com `code: "family_access_denied"`.
   - Requisição com membro autorizado → `200` com `email` e `role`.
   - Rota `/api/v1/alexa/stream` continua usando exclusivamente `X-Alexa-Skill-Secret`.
2. **Frontend Unit (`npm test` — Vitest):**
   - `authGuard` bloqueia `/live` quando anônimo e redireciona para `/login`.
   - `AuthService` transita corretamente para `denied` ao receber `403` e limpa estado em `logout()`.
   - `LoginPageComponent` exibe pílula `Conta fora da família autorizada` no estado `denied` e mantém botão Apple com badge *"Em breve"* quando `authAppleEnabled=false`.
3. **E2E (`npm run test:e2e` — Playwright `1440×900` e `430×932`):**
   - Fluxo feliz: `/` (`00 · Chegada`) → clique em `Entrar →` → `/login` (`06`) → clique em `Continuar com Google` → entra em `/live`.
   - Fluxo negado: login com conta não autorizada → exibe `06B` (`Conta fora da família autorizada`) → clique em `Tentar outra conta` limpa o erro.
   - Zero cards aninhados nas telas `00`, `06` e `06B`; zero jargões técnicos; **CLS `<= 0.001`** em ambos os viewports.
