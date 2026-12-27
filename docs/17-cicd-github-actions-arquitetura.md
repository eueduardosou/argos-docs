# 17 — Arquitetura de CI/CD com GitHub Actions & GCP Workload Identity Federation (OIDC)

Este documento define a arquitetura de **Integração Contínua (CI)** e **Entrega Contínua (CD)** do **Argos v4** usando **GitHub Actions**, autenticação **sem chaves estáticas** via **Workload Identity Federation (OIDC)** no Google Cloud e publicação seletiva por camada com smoke tests automáticos.

---

## 1. Visão Geral da Arquitetura (Fluxo Ponta a Ponta)

```mermaid
flowchart TB
    DEV["Push / Pull Request\n(branch main)"] --> CI

    subgraph CI["Workflow 1: .github/workflows/ci.yml (Quality Gate)"]
        direction LR
        FE["test-frontend\n(Build + DS 6 + Angular 18)"]
        DN["test-dotnet\n(.NET 9 xUnit 19)"]
        PY["test-python\n(Bridge unittest 13)"]
        AX["test-alexa\n(Node Test 3)"]
        FE --> E2E["test-e2e-performance\n(Playwright 14:\n1440x900 + 430x932,\nCLS=0, TTFF/Reload)"]
    end

    CI -->|"100% Verde na branch main"| CD

    subgraph CD["Workflow 2: .github/workflows/cd-production.yml (OIDC)"]
        PLAN["plan-deploy\n(git diff seletivo ou workflow_dispatch)"]
        PLAN -->|"services/tutk-bridge-python/**"| VM["deploy-bridge-vm\n(SCP + SSH via IAP →\ndocker compose ARM64)"]
        PLAN -->|"services/api-dotnet/**"| CR["deploy-api-cloudrun\n(Cloud Build :GITHUB_SHA →\nCloud Run motocam-api)"]
        PLAN -->|"apps/web-angular/**\nlibs/design-system/**"| FB["deploy-web-firebase\n(Build + Secret Manager\nconfig.json → Firebase)"]
        VM & CR & FB --> SMOKE["verify-production\n(/health=200, /auth/me=401,\nPWA title Argos)"]
    end
```

---

## 2. Princípios de Segurança & Confiabilidade

| Princípio | Implementação no Argos v4 |
| --- | --- |
| **Zero chaves JSON estáticas** | Autenticação via **OIDC (`id-token: write`)** + **GCP Workload Identity Federation** (`google-github-actions/auth@v2`). Nenhuma chave privada de Service Account fica salva no GitHub. |
| **Princípio do menor privilégio** | Service Account dedicada `argos-github-deployer@motocam-studio-203.iam.gserviceaccount.com` restrita ao repositório específico no GitHub (`attribute.repository`). |
| **Gate obrigatório antes do deploy** | `cd-production.yml` só dispara automaticamente via `workflow_run` quando `CI — Quality & Performance Gate` concluir com `conclusion == 'success'` na branch `main`. |
| **Proteção contra concorrência** | `concurrency: { group: cd-production, cancel-in-progress: false }` impede dois deploys simultâneos colidirem na VM, Cloud Run ou Firebase. |
| **Ambiente protegido (`production`)** | Os jobs de deploy usam `environment: production`, permitindo ativar aprovação manual no GitHub (*Required reviewers*) sem alterar o YAML. |
| **Segredos em runtime** | `config.json` do PWA **nunca** entra no Git; é gerado efemeramente no job `deploy-web-firebase` lendo `api-access-token` diretamente do **GCP Secret Manager**. |
| **Imutabilidade de imagem** | Imagens `.NET 9` são tagueadas com `:${GITHUB_SHA}` no Artifact Registry (facilitando auditoria e rollback para qualquer commit). |
| **Acesso seguro à VM** | `gcloud compute scp` e `gcloud compute ssh` usam `--tunnel-through-iap` (sem depender de porta 22 aberta para a internet). |

---

## 3. Workflows Implementados

### 3.1 Continuous Integration — `.github/workflows/ci.yml`
- **Triggers:** `pull_request` e `push` em `main`.
- **Concorrência:** cancela execuções antigas do mesmo PR (`cancel-in-progress: true`).
- **Jobs paralelos:**
  1. `test-frontend`: Node 22 + `npm ci` + `npm run build` + `ng test design-system --watch=false` + `npm test`.
  2. `test-dotnet`: .NET 9 SDK + `dotnet test services/api-dotnet.Tests/MotoCam.Api.Tests.csproj --configuration Release`.
  3. `test-python`: Python 3.12 + `python3 -m unittest discover -s services/tutk-bridge-python/tests -v`.
  4. `test-alexa`: Node 22 + `node --test alexa-skill/test/handler.test.mjs`.
  5. `test-e2e-performance` (depende de `test-frontend`): instala Chromium do Playwright, executa `desktop-1440` (`1440×900`) + `iphone-pro-max` (`430×932`) validando `CLS <= 0.001` e budgets de mídia; faz upload dos traces em caso de falha (`retention-days: 7`).

### 3.2 Continuous Deployment — `.github/workflows/cd-production.yml`
- **Triggers:**
  - Automático após `CI — Quality & Performance Gate` verde em `main`.
  - Manual (`workflow_dispatch`) com escolha de escopo: `all`, `web`, `api` ou `bridge`.
- **Detecção seletiva de escopo (`plan-deploy`):**
  - Altera `apps/web-angular/**`, `libs/design-system/**`, `angular.json`, `package.json`, `firebase.json` → publica **Firebase Hosting**.
  - Altera `services/api-dotnet/**` → publica **Cloud Run (`motocam-api`)**.
  - Altera `services/tutk-bridge-python/**` → publica **VM ARM64 (`motocam-bridge-arm64`)**.
- **Validação pós-deploy (`verify-production`):**
  - Verifica `GET /health` (`HTTP 200`), `GET /api/v1/auth/me` sem token (`HTTP 401` fail-closed) e `<title>Argos` no Firebase Hosting, registrando o resultado no **GitHub Step Summary**.

---

## 4. Bootstrap Único no GCP & GitHub (Setup em 5 Minutos)

Substitua `<SEU_ORG_OU_USER>/<SEU_REPO>` pelo caminho real do repositório no GitHub:

### 4.1 Criar Service Account e Papéis Mínimos no GCP
```bash
export PROJECT_ID="motocam-studio-203"
export PROJECT_NUMBER="337059911573"
export GITHUB_REPO="<SEU_ORG_OU_USER>/<SEU_REPO>"
export SA_NAME="argos-github-deployer"
export SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud iam service-accounts create "$SA_NAME" \
  --display-name="Argos GitHub Actions Deployer" \
  --project="$PROJECT_ID"

for ROLE in \
  roles/cloudbuild.builds.editor \
  roles/run.admin \
  roles/iam.serviceAccountUser \
  roles/artifactregistry.writer \
  roles/firebasehosting.admin \
  roles/secretmanager.secretAccessor \
  roles/compute.instanceAdmin.v1 \
  roles/iap.tunnelResourceAccessor; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="$ROLE"
done
```

### 4.2 Criar Workload Identity Pool & Provider (OIDC)
```bash
gcloud iam workload-identity-pools create "github-pool" \
  --location="global" \
  --display-name="GitHub Actions Pool" \
  --project="$PROJECT_ID"

gcloud iam workload-identity-pools providers create-oidc "github-provider" \
  --location="global" \
  --workload-identity-pool="github-pool" \
  --display-name="GitHub OIDC Provider" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository=='${GITHUB_REPO}'" \
  --project="$PROJECT_ID"

gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/${GITHUB_REPO}"
```

### 4.3 Variáveis no GitHub (`Settings → Secrets and variables → Actions → Variables`)

> **Nenhuma Secret privada necessária** — apenas 3 **Variables** públicas de identificação:

| Variable | Valor |
| --- | --- |
| `GCP_PROJECT_ID` | `motocam-studio-203` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/337059911573/locations/global/workloadIdentityPools/github-pool/providers/github-provider` |
| `GCP_DEPLOY_SA` | `argos-github-deployer@motocam-studio-203.iam.gserviceaccount.com` |

---

## 5. Estratégia de Rollback Rápido

| Camada | Comando de Rollback (< 30 segundos) |
| --- | --- |
| **Cloud Run (`.NET 9`)** | `gcloud run services update-traffic motocam-api --to-revisions=<REVISAO_ANTERIOR>=100 --region=us-central1 --project=motocam-studio-203` |
| **Firebase Hosting (PWA)** | `firebase hosting:rollback --project motocam-studio-203` (ou 1 clique no Console Firebase Hosting) |
| **VM ARM64 (Bridge)** | Reexecutar `workflow_dispatch` (`target: bridge`) no commit anterior estável ou `git checkout <sha>` + `docker compose up -d --build` |

---

## 6. Impacto de Custo (FinOps)
- **GitHub Actions:** `2.000 minutos/mês` gratuitos em repositórios privados (e ilimitado em públicos) — cada execução completa CI+CD consome ~4–6 minutos (**$0/mês**).
- **Artifact Registry:** protegido pela cleanup policy `keep-only-2-images` já configurada em `infra/terraform/main.tf` (**$0/mês**).
- **Cloud Build:** `120 build-minutes/dia` gratuitos (**$0/mês**).


---

## 7. Ambiente de Desenvolvimento (`develop`) — Promoção Segura antes de `main`

Para validar features, layout e integrações em nuvem real antes de afetar produção, a arquitetura inclui um **ambiente `dev` isolado a custo $0/mês**:

```mermaid
flowchart LR
    FEAT["feature/*"] -->|"PR + CI (73 testes)"| DEVBR["branch: develop"]
    DEVBR -->|"cd-dev.yml (automático)"| DEVENV["Ambiente DEV ($0/mês)\n• Cloud Run: motocam-api-dev\n• Firebase Preview Channel: dev"]
    DEVENV -->|"Validação funcional & UX"| PRMAIN["PR develop → main\n+ CI (73 testes)"]
    PRMAIN -->|"Merge + cd-production.yml"| PRODENV["Ambiente PRODUÇÃO\n• Cloud Run: motocam-api\n• Firebase Hosting: live\n• VM ARM64: bridge"]
```

### Comparativo Dev vs. Produção

| Componente | Ambiente **Dev (`develop`)** | Ambiente **Produção (`main`)** | Custo Extra |
| --- | --- | --- | --- |
| **Workflow CD** | `.github/workflows/cd-dev.yml` (`environment: development`) | `.github/workflows/cd-production.yml` (`environment: production`) | $0 |
| **PWA Frontend** | Firebase Hosting **Preview Channel `dev`** (`--expires 30d`, URL `motocam-studio-203--dev-*.web.app`) | Firebase Hosting **Live** (`https://motocam-studio-203.web.app`) | $0 |
| **API `.NET 9`** | Cloud Run **`motocam-api-dev`** (`min=0`, `max=1`, `ASPNETCORE_ENVIRONMENT=Staging`, tag `:dev-${GITHUB_SHA}`) | Cloud Run **`motocam-api`** (`min=0`, `max=1`, `Production`, tag `:${GITHUB_SHA}`) | $0 (Free Tier) |
| **Bridge / Vídeo** | Reaproveita a VM ARM64 existente via `TUTK_BRIDGE_URL` (sem 2ª VM paga) | VM ARM64 `motocam-bridge-arm64` (deploy via IAP) | $0 |
| **Proteção de Branch** | Exige `CI — Quality & Performance Gate` verde | Exige `CI` verde + revisão do PR vindo de `develop` | — |

### Como criar a branch `develop` e ativar o fluxo
```bash
git checkout -b develop
git push -u origin develop
```
No GitHub (`Settings → Branches → Branch protection rules`):
- **`develop`:** exigir status checks do workflow `CI — Quality & Performance Gate`.
- **`main`:** exigir Pull Request + status checks do `CI — Quality & Performance Gate` (e, opcionalmente, *Required reviewers* no `environment: production`).


---

## 8. Evidência do Provisionamento Atual (Produção & Dev Ativos)

| Ambiente | PWA (Firebase Hosting) | API `.NET 9` (Cloud Run) | Service Account & Segurança |
| --- | --- | --- | --- |
| **Produção (`main`)** | `https://motocam-studio-203.web.app` | `https://motocam-api-g7nz2iwuaa-uc.a.run.app` (`motocam-api-00007-6r7`) | `motocam-api-sa@motocam-studio-203.iam.gserviceaccount.com` · `/health=200` · `/api/v1/auth/me=401` |
| **Dev (`develop`)** | `https://motocam-studio-203--dev-j06m48po.web.app` *(channel `dev`, 30d)* | `https://motocam-api-dev-g7nz2iwuaa-uc.a.run.app` (`motocam-api-dev-00003-k5q`) | `motocam-api-sa@motocam-studio-203.iam.gserviceaccount.com` · `ALLOWED_ORIGINS` restrito ao domínio `dev` · `/health=200` · `/api/v1/auth/me=401` |

> **Lição registrada durante o provisionamento de Dev:** o Cloud Run por padrão usa a Compute Engine default service account (`337059911573-compute@developer.gserviceaccount.com`), que **não** possui permissão `roles/secretmanager.secretAccessor`. Por isso, tanto `cd-dev.yml` quanto `infra/terraform/argos-v4-dev.tf` passam explicitamente `--service-account=motocam-api-sa@motocam-studio-203.iam.gserviceaccount.com`.


### Promoção Automática via Release PR (`open-release-pr`)
- Ao finalizar o pipeline de **Dev** (CI verde + deploy em `motocam-api-dev` / Preview Channel `dev` + smoke test), o job `open-release-pr` cria automaticamente (ou atualiza, sem duplicar) um **Pull Request `develop → main`** com os links de Dev e o commit SHA validado.
- Requisito único no repositório GitHub (`Settings → Actions → General → Workflow permissions`): habilitar **"Allow GitHub Actions to create and approve pull requests"**.
- Ao aprovar e mergear esse PR na `main`, o workflow `cd-production.yml` executa o gate de CI e publica automaticamente em produção.
