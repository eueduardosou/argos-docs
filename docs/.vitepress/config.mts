import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid({
  lang: 'pt-BR',
  title: 'Argos',
  description: 'Documentação Arquitetural, Engenharia Reversa, Funções, Libs & Diagramas — Argos v4',
  base: '/argos-docs/',
  ignoreDeadLinks: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: '/argos-docs/icons/icon-192.png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap',
      },
    ],
  ],
  themeConfig: {
    logo: '/icons/icon-192.png',
    siteTitle: 'Argos Docs',
    search: {
      provider: 'local',
    },
    nav: [
      { text: 'Arquitetura', link: '/00-arquitetura' },
      { text: 'Angular PWA & Liquid Glass', link: '/21-spec-deterministica-angular-pwa' },
      { text: 'Funções & Libs', link: '/referencia/funcoes-e-libs' },
      { text: 'Streaming & TUTK', link: '/09-streaming-transcode-e-ios-mse' },
      { text: 'PRDs & TDD', link: '/prds/00-ROADMAP-E-ARQUITETURA-DE-FLUXOS' },
    ],
    sidebar: [
      {
        text: 'Visão Geral & Arquitetura',
        items: [
          { text: '00 · Arquitetura & Roteamento', link: '/00-arquitetura' },
          { text: '01 · ADRs (001 a 014)', link: '/01-adrs' },
          { text: '03 · Contratos de API (.NET 9)', link: '/03-api-contracts' },
          { text: '15 · Domain Model v4 (Security Hub)', link: '/15-domain-model-v4-security-hub-auth-media' },
        ],
      },
      {
        text: 'Angular PWA · Liquid Glass & Evals',
        items: [
          { text: '19 · Domain Model (Angular PWA)', link: '/19-domain-model-angular-pwa' },
          { text: '20 · Design System & Liquid Glass', link: '/20-design-system-liquid-glass' },
          { text: '21 · Spec Determinística (E0 → E5)', link: '/21-spec-deterministica-angular-pwa' },
          { text: '22 · Evals & Validação por Etapa', link: '/22-evals-validacao-por-etapa' },
        ],
      },
      {
        text: 'Referência Técnica Profunda',
        items: [
          { text: 'Funções, Módulos & Bibliotecas', link: '/referencia/funcoes-e-libs' },
          { text: 'Digest Automático (Amazon Bedrock)', link: '/referencia/ai-architecture-digest' },
          { text: 'Relatório de Verificação (73/73)', link: '/referencia/verify' },
        ],
      },
      {
        text: 'Frontend, UX & Design System',
        items: [
          { text: '02 · Design System Spec', link: '/02-design-system-spec' },
          { text: '07 · CSS Moderno Nativo', link: '/07-design-system-css-moderno' },
          { text: '08 · Linguagem Ubíqua & Heurísticas', link: '/08-linguagem-ubiqua-e-heuristicas' },
          { text: '16 · Figma Modo Claro & Evals', link: '/16-figma-light-mode-ux-spec-and-evals' },
        ],
      },
      {
        text: 'Engenharia Reversa, Mídia & IoT',
        items: [
          { text: '06 · Bibliotecas Proprietárias TUTK', link: '/06-bibliotecas-proprietarias-tutk' },
          { text: '09 · Streaming 1080p, FFmpeg & iOS MSE', link: '/09-streaming-transcode-e-ios-mse' },
          { text: '14 · Multi-Cloud GCP + AWS Rekognition', link: '/14-multicloud-gcp-aws-rekognition' },
          { text: '18 · Alexa & HomeKit (Scrypted / Monocle)', link: '/18-alexa-bridge-sem-lambda' },
        ],
      },
      {
        text: 'Infraestrutura, CI/CD & Post-Mortem',
        items: [
          { text: '04 · Harness Engineering', link: '/04-harness-engineering' },
          { text: '05 · Custos GCP & FinOps', link: '/05-gcp-cost-and-infra' },
          { text: '10 · VM ARM64, Deploy & Observabilidade', link: '/10-vm-arm64-deploy-e-observabilidade' },
          { text: '11 · Troubleshooting & Lições Aprendidas', link: '/11-troubleshooting-e-licoes-aprendidas' },
          { text: '17 · CI/CD GitHub Actions, OIDC & Dev', link: '/17-cicd-github-actions-arquitetura' },
        ],
      },
      {
        text: 'PRDs & TDD (Argos v4)',
        collapsed: true,
        items: [
          { text: 'Roadmap Mestre de Fluxos', link: '/prds/00-ROADMAP-E-ARQUITETURA-DE-FLUXOS' },
          { text: 'Cenários de Teste TDD (46 fatias)', link: '/prds/01-CENARIOS-DE-TESTE-TDD' },
          { text: 'PRD-01 · DS Claro & Roteamento', link: '/prds/PRD-01-design-system-claro-argos-e-roteamento' },
          { text: 'PRD-02 · Chegada & Acesso Familiar', link: '/prds/PRD-02-chegada-e-acesso-familiar' },
          { text: 'PRD-03 · Ao Vivo Zero-Lag & Performance', link: '/prds/PRD-03-ao-vivo-zero-lag-controles-e-tela-cheia' },
          { text: 'PRD-04 · Hub Multi-Câmeras & Onboarding', link: '/prds/PRD-04-hub-multi-cameras-e-onboarding' },
          { text: 'PRD-05 · Histórico, Pet Detail & Exportação', link: '/prds/PRD-05-historico-alerta-pet-e-exportacao-nativa' },
          { text: 'PRD-06 · Configuração Geral & Família', link: '/prds/PRD-06-configuracao-geral-e-familia' },
          { text: 'PRD-07 · Migração Cloud Real', link: '/prds/PRD-07-migracao-cloud-firebase-firestore-gcs' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/eueduardosou/argos-docs' }],
    footer: {
      message: 'Argos — Sua casa sob olhar atento. Documentação gerada e atualizada com VitePress + Amazon Bedrock.',
    },
  },
  mermaid: {
    theme: 'default',
  },
});
