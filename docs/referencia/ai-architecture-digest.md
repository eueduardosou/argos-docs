# Digest Arquitetural Automático (Amazon Bedrock)

> Esta página é atualizada automaticamente pela pipeline `.github/workflows/ai-docs-sync-and-pages.yml` utilizando a **Converse API do Amazon Bedrock** (`scripts/ai_update_docs.py`) sempre que há mudanças relevantes na documentação ou nos contratos do projeto.

## Estado Atual Consolidado (Argos v4)

- **Identidade & UX:** Modo Claro padrão (`Semantic / Color · Light`), identidade **Argos** (*"Sua casa sob olhar atento."*), ícones PNG nativos para iOS (`180/192/512px`) e paridade **Web `1440×900` + iPhone 15 Pro Max `430×932`**.
- **Segurança & Auth:** Ports & Adapters com `FirebaseJwtAuthVerifier` (RS256 JWKS + allowlist familiar + fail-closed em produção), `AesGcmCredentialProtector` (AES-256-GCM) e OIDC Workload Identity Federation no CI/CD (zero chaves JSON estáticas).
- **Mídia Zero-Lag & IoT:** WebRTC prioritário com fallback MSE (`2.5s`), `H264KeyframeGate` + `BoundedFrameQueue`, Hub multi-câmeras open-source (`go2rtc`) com plugin TUTK opcional, e integração **Apple HomeKit + Amazon Alexa** via **Scrypted** (`rtsps://104-155-164-177.nip.io:8322/mdy2500`).
- **Qualidade Verificada:** **74 testes automatizados passando** (Design System, Angular 21, `.NET 9`, Python, Alexa e Playwright E2E + CLS `0.000` + Media Performance), ambiente **Dev (`develop`)** a **$0/mês** e **Release PR automático** para `main`.
