# 04 — Harness Engineering no MotoCam Studio

Este documento explica **o que é Harness Engineering** e define os guardrails, contratos e verificações que governam o desenvolvimento do **MotoCam Studio**.

---

## 1. O que é Harness Engineering?
Em engenharia de software assistida por IA (e em times modernos), **Harness Engineering** significa investir primeiro no **ambiente de verificação e controle ("harness")** que envolve o código, em vez de sair codando às cegas:

1. **Contratos explícitos:** fronteiras entre serviços definidas antes da implementação (OpenAPI, tokens de Design System, schemas de evento).
2. **Invariantes mecânicas:** regras que a própria máquina verifica (compilador, linter, gerador de tipos, alertas de custo), em vez de depender da memória humana.
3. **Feedback loops rápidos e isolados:** poder testar o Design System (Storybook), a API `.NET` (testes de contrato) e o fluxo de mídia de forma independente.
4. **Decisões rastreáveis:** todo trade-off relevante vira um ADR em `docs/01-adrs.md`.

---

## 2. Invariantes do Projeto (Regras Inegociáveis)

| Área | Invariante | Como é verificada |
| --- | --- | --- |
| **Segurança** | Zero senhas, tokens VSaaS, chaves VAPID ou JSON de Service Account no Git | `.gitignore` + pre-commit/grep check + GCP Secret Manager |
| **Contratos API** | Frontend Angular nunca "chuta" nomes de campos da API `.NET` | OpenAPI 3.1 exportado pelo `.NET` → `openapi-typescript` gera tipos no Angular |
| **Design System** | Zero frameworks utilitários externos, `@layer` obrigatório, zero `transition: all`, zero `scale(0)` / `ease-in`, `color-mix(in oklab, ...)` (nunca `in oklch` com neutros), Lighthouse Accessibility = `100`, alvos de toque ≥ `44px` | Auditoria estática + validação em `docs/design-mockups/` e Storybook via Chrome DevTools MCP |
| **Latência de Vídeo** | Player deve manter atraso `< 1.0s` da borda ao vivo e `readyState === 4` sem spinner infinito | Verificação automatizada no Chrome DevTools (`currentTime` e `buffered`) |
| **Resiliência TUTK** | Queda de rede ou timeout na câmera nunca derruba a API; reconexão automática com backoff | Loop de reconexão isolado no `tutk-bridge` + healthcheck HTTP |
| **Orçamento GCP** | Nunca estourar os US$ 300 de trial por surpresa | GCP Budget Alerts em **25% (US$ 75)**, **50% (US$ 150)** e **80% (US$ 240)** + lifecycle de 30 dias no GCS + cooldown de 45s na chamada Gemini Vision |
| **Escopo Modern-Only** | Zero `zone.js`, polyfills legados ou fallback HLS; foco exclusivo em Angular 21 Zoneless + WebRTC/MSE | Check em `angular.json`/`package.json` + contrato OpenAPI contendo apenas `webrtcUrl` e `mseWsUrl` |

---

## 3. Pipeline de Verificação (`make verify`)
Antes de concluir qualquer fase ou PR, o harness executa um único comando de verificação local:

1. **Design System & Angular:**
   - `npm run lint` (ESLint + regras de acessibilidade de template Angular)
   - `npm run build` (TypeScript strict mode)
   - `npm run build-storybook` (garante que todas as stories compilam sem erro)
2. **Backend .NET 9:**
   - `dotnet build --warnaserror`
   - `dotnet test` (testes unitários + testes de contrato OpenAPI + mock do Firestore/Bridge)
   - Exportação do `openapi.json` e verificação de drift com os tipos TypeScript do Angular (`git diff --exit-code`).
3. **Python TUTK Bridge:**
   - `ruff check` + `pytest` (testes do ring-buffer, parser VSaaS e formato binário dos structs `AVIOCTRL`).
4. **Infraestrutura (Terraform):**
   - `terraform fmt -check` + `terraform validate`.

---

## 4. Definição de "Pronto" por Fase (Definition of Done)
Nenhuma fase avança para a próxima sem cumprir os 3 critérios:
1. **Evidência executada:** build/testes passando e validação visual real (no Storybook / Chrome DevTools ou teste ao vivo na câmera).
2. **ADR atualizado:** se alguma decisão técnica mudou durante a fase, registrar em `docs/01-adrs.md`.
3. **Guia de Estudo publicado:** documento correspondente em `docs/study-guides/` escrito para estudo posterior.
