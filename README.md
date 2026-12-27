# Argos — Documentação Técnica & Arquitetura

Portal público de documentação do **Argos** (*"Sua casa sob olhar atento."*), construído com **VitePress + Mermaid** e atualizado automaticamente via **GitHub Actions + Amazon Bedrock (Converse API)**.

- **GitHub Pages:** https://eueduardosou.github.io/argos-docs/

## Desenvolvimento Local
```bash
npm install
npm run docs:dev
npm run docs:build
```

## Atualização Automática por IA (Amazon Bedrock)
Para ativar o job de atualização automática via **Amazon Bedrock** na pipeline `.github/workflows/ai-docs-sync-and-pages.yml`, configure em `Settings → Secrets and variables → Actions`:
- **Secrets:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (com permissão `bedrock:InvokeModel` na região configurada)
- **Variables (opcional):** `AWS_REGION` (padrão `us-east-2`), `BEDROCK_MODEL_ID` (padrão `us.amazon.nova-pro-v1:0`)
