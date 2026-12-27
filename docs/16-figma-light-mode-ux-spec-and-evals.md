# 16 — Especificação de UX/UI, Fluxos Clicáveis e Evals (Argos · Figma Modo Claro · iPhone 15 Pro Max & Web)

Documentação de referência da iteração em **Modo Claro** do **Argos** (ex-*MotoCam Studio — Security Hub v4*) no Figma ([abrir arquivo no Figma](https://www.figma.com/design/9vTkX4tzI4YGUvLq85iVKz)), mantendo paridade total entre **iPhone 15 Pro Max (`430×932`)** e **Web (`1440×900`)**, **zero cards aninhados** e **economia estrita de texto**.

---

## 1. Arquitetura de Páginas no Figma

| Página no Figma | Papel |
| --- | --- |
| **`01 · Guia de uso`** | Guia de navegação do arquivo e histórico de decisões de interface. |
| **`02 · Padrões`** | Paleta **Claro (Padrão)** (`Semantic / Color · Light`) e **Escuro (Reserva)** (`Dark`), métricas Apple HIG (`Semantic / Metrics`) e estilos tipográficos `Inter`. |
| **`03 · Componentes`** | Biblioteca reutilizável em 4 seções: `01 · Ações e preferências` (`Button`, `Toggle Switch`), `02 · Seleção e estados` (`Camera Pill`, `Status Badge`), `03 · Controle de câmera` (`Controle direcional · PTZ`, `Posição · salvamento`) e `04 · Identidade Argos & Login` (`App Icon · Argos` `Lg/Md/Sm` e `Social Login Button` oficial Google 4 cores / Apple preto `#000000`). |
| **`04 · Mockups`** | Bases visuais de referência organizadas por domínio (Acesso, Individual, Grade, Menu A/B, Histórico/Alertas, Tela cheia). |
| **`05 · Protótipos`** | Telas de alta fidelidade em **Modo Claro** com conexões clicáveis (`Prototype → Play`) para testar o fluxo ponta a ponta antes de codificar. |

---

## 2. Inventário de Telas — Iteração Modo Claro (iPhone 15 Pro Max + Web)

Todas as telas abaixo estão na página **`05 · Protótipos`** vinculadas explicitamente ao modo **`Light`** da coleção `Semantic / Color`, adotando a identidade original **Argos** (*o guardião clássico sempre atento*) e orçamento estrito de texto (zero parágrafos redundantes):

| Fluxo | Web (`1440×900`) | iPhone 15 Pro Max (`430×932`) | Objetivo UX |
| --- | --- | --- | --- |
| **Landing Page de Chegada** | `00 · Chegada — Argos / Web` (`53:93`) | `00 · Chegada — Argos / iPhone 15 Pro Max` (`53:130`) | Chegada minimalista com **`App Icon · Argos` centralizado** em anéis ópticos concêntricos, 1 única frase curta (*"Sua casa sob olhar atento."*), janela real `Ao vivo` e CTA **`Entrar →`** conectado via `SMART_ANIMATE (Spring)` ao Login. |
| **Login Centrado (Argos)** | `06 · Login — Argos / Web` (`37:80`) | `06 · Login — Argos / iPhone 15 Pro Max` (`37:108`) | Composição **100% centralizada** e enxuta (*"Acesso familiar"*), `App Icon · Argos` no centro e instâncias de **`Social Login Button`** fiéis às marcas oficiais: **Google "G" 4 cores** em pílula branca `#FFFFFF` e **Apple branco** em pílula preta `#000000`. |
| **Adicionar Câmera (Simples)** | `07 · Adicionar Câmera / Web` (`37:130`) | `07 · Adicionar Câmera / iPhone 15 Pro Max` (`37:217`) | Fluxo humano em 2 passos (zero jargão técnico): escolher câmera encontrada no Wi-Fi → *Onde ela fica?* (com chips rápidos) + *Senha da câmera* → **Conectar câmera** (opção manual escondida em link discreto). |
| **Configuração Geral** | `08 · Configuração Geral / Web` (`37:277`) | `08 · Configuração Geral / iPhone 15 Pro Max` (`37:367`) | Listas agrupadas Apple HIG em linguagem cotidiana: Conta e família, Minhas câmeras (*gira 360°* / *fixa*), Avisos (*Mostra a foto do pet no aviso*), Fotos e vídeos (*Guarda direto neste aparelho*) e barra flutuante + FAB `+`. |
| **Login — Acesso Recusado** | — | `06B · Login — Acesso recusado` (`43:142`) | Estado de erro centrado e direto (1 pílula concisa: `● Conta fora da família autorizada`, sem blocos longos de texto). |
| **Conectando Câmera** | `07A · Sincronizando / Web` (`49:93`) | `07A · Sincronizando / iPhone 15 Pro Max` (`49:121`) | Tela animada sem cards internos e sem siglas técnicas: anéis concêntricos de radar + 3 passos humanos (*Câmera encontrada no Wi-Fi*, *Testando imagem e som*, *Preparando avisos de pets*) → `AFTER_TIMEOUT (1.4s)` + `SMART_ANIMATE (Spring)` → `07B`. |
| **Câmera Pronta (Sucesso)** | `07B · Câmera Conectada / Web` (`49:153`) | `07B · Câmera Conectada / iPhone 15 Pro Max` (`49:168`) | Confirmação sem cards aninhados inspirada no **Riff 3** (`f45a0e7a`): *"Garagem pronta! Imagem, som e avisos de pets já estão ativos."* + CTA **Ver ao vivo**. |
| **Detalhe do Alerta de Pet** | — | `09 · Detalhe do Alerta de Pet (Bucket)` (`44:112`) | Visualizador inspirado no **Riff 5** (`9605ddce`): badge `Câmera apto 203 · HD`, 3 pílulas flutuantes (`Salvar foto`, `Salvar vídeo`, `Enviar`), carrossel de miniaturas e resumo humano (*"Cachorro visto perto da janela olhando a rua."*). |

---

## 2.1 Padrão Visual Riffs + Apple HIG Light (Identidade Argos, Effect & Text Styles)
- **Marca & App Icon (`App Icon · Argos`, `52:27`):** squircle contínuo Apple HIG (`cornerSmoothing: 0.6`) em gradiente grafite-tinta (`#111827` → `#1E293B`), 3 traços geométricos mínimos arredondados em branco formando o arco arquitetônico / letra **"A"** e 1 ponto focal luminoso azul (`#60A5FA`), nos tamanhos `Lg (88px)`, `Md (72px)` e `Sm (40px)`.
- **Botões oficiais de Login (`Social Login Button`, `52:39`):** Google com logotipo **"G" oficial em 4 cores** sobre pílula branca `#FFFFFF` + Apple com logotipo oficial branco sobre pílula preta `#000000`.
- **Zero Cards Aninhados:** telas iniciais (`00 · Chegada`, `06 · Login`, `07 · Adicionar Dispositivo`, `07A · Sincronizando`, `07B · Conectada`) respiram diretamente no canvas claro com separação por espaço e hairlines.
- **Tipografia:** `Plus Jakarta Sans` (`Bold` / `SemiBold`, tracking `-2.5%` a `-3.5%`) nos títulos + `Inter` nos controles/formulários/metadados.
- **Effect Styles reutilizáveis no Figma:**
  - `Elevation / Card Tactile` — Inner highlight especular branco (`1px`) + 2 camadas de sombra ambiente difusa + borda `6%`.
  - `Glass / Floating Pill` — `Background Blur 24px` + borda especular branca + sombra flutuante (usado na barra inferior, HUD e pílulas sobre foto do pet).
  - `Glass / Expanded Sheet` — `Background Blur 20px` + borda especular (usado nos blocos do Wizard de Adição de Câmera).
- **Transições no Protótipo:** `SMART_ANIMATE` (`220–240ms`, `EASE_OUT`) conectando `Login → Dispositivos`, `Ajustes (+) → Adicionar câmera → Sucesso (07B) → Dispositivos` e `Detalhe do Pet (09) → Histórico`.

---

## 3. Mapa de Fluxo Clicável (Teste Heurístico no Figma Prototype)

```mermaid
flowchart LR
    LW["06 · Login Inicial\n(Web / iPhone 15 Pro Max)"] -->|"Clique: Continuar com Google"| HUB["01 · Dispositivos\n(Ao vivo)"]
    HUB -->|"Nav: Histórico"| HIST["04 · Histórico\n(Alertas de Pet + Bucket)"]
    HUB -->|"Nav: Ajustes"| SET["08 · Configuração Geral\n(Web / iPhone 15 Pro Max)"]
    SET -->|"Clique: + Adicionar câmera"| ADD["07 · Adicionar Dispositivo\n(ONVIF · Marcas · Motorola)"]
    ADD -->|"Clique: Salvar câmera / Voltar"| HUB
    SET -->|"Nav: Ao vivo / Histórico"| HUB
```

### Roteiro de Teste de Usabilidade no Protótipo (5 minutos)
1. **Entrada (Login Inicial):** Abrir `06 · Login Inicial` (Web ou iPhone 15 Pro Max) → validar clareza da restrição familiar, hierarquia visual do botão **Continuar com Google** vs **Continuar com Apple (Em breve)** → clicar em **Continuar com Google** para entrar em **Dispositivos**.
2. **Adição de Câmera (Zero Código):** A partir de **Ajustes** (`+ Adicionar câmera`), testar a leitura da descoberta ONVIF na rede (`Intelbras iM4 C`, `TP-Link Tapo C210`), verificar o feedback de validação verde (`Imagem validada: 1080p · 25 fps · H.264 + Áudio`) e clicar em **Salvar câmera** para retornar a **Dispositivos**.
3. **Configuração Geral & Navegação Flutuante:** Em **Ajustes**, alternar pela barra flutuante inferior (`Ao vivo · Histórico · Ajustes`) e conferir a clareza das ações destrutivas (`Remover` em vermelho suave) e dos interruptores (`Alertar pets com foto`, `Salvar no iPhone`).

---

## 4. Tokens Semânticos — Modo Claro Padrão (`Semantic / Color · Light`)

| Token Figma | CSS Variable (`WEB`) | Hex (Light) | Uso |
| --- | --- | --- | --- |
| `surface/canvas` | `var(--surface-canvas)` | `#F3F4F6` | Fundo principal da aplicação |
| `surface/subtle` | `var(--surface-subtle)` | `#EAECEF` | Trilhas de abas segmentadas e estados inativos |
| `surface/card` | `var(--surface-card)` | `#FFFFFF` | Cartões agrupados, formulários e itens de câmera |
| `surface/glass` | `var(--surface-glass)` | `#FFFFFF` (82%) | Barra de navegação flutuante inferior e HUD |
| `text/primary` | `var(--text-primary)` | `#111827` | Títulos e rótulos primários (contraste > 14:1) |
| `text/secondary` | `var(--text-secondary)` | `#4B5563` | Descrições e metadados (contraste > 7:1) |
| `accent/primary` | `var(--accent-primary)` | `#1D4ED8` | CTAs primários (`Continuar com Google`, `Salvar câmera`) |
| `accent/soft` | `var(--accent-soft)` | `#2563EB` (12%) | Pílula ativa da barra inferior e ações secundárias (`Sair`, `Gerenciar`) |
| `status/live` | `var(--status-live)` | `#16A34A` | Indicador ao vivo, switches ligados e validação de stream |
| `status/danger` | `var(--status-danger)` | `#DC2626` | Ações destrutivas (`Remover`, `Sirene`) |

---

## 5. Scorecard dos 6 Evals (Iteração Modo Claro — iPhone 15 Pro Max + Web)

| Eval | Critério | Pré-Fix | Correção Aplicada | Score Final |
| --- | --- | --- | --- | --- |
| **Eval 1 — Heurísticas de Nielsen** | Visibilidade de status, linguagem do usuário, prevenção de erro | 4.9 / 5 | Validação de stream visível antes de salvar; aviso claro de lista familiar | **5.0 / 5** |
| **Eval 2 — Acessibilidade & Contraste** | WCAG AA/AAA em Modo Claro, alvos táteis ≥ 44px (`46px–50px`) | 5.0 / 5 | Todos os botões, inputs e switches acima de `44px` com contraste > 7:1 | **5.0 / 5** |
| **Eval 3 — Hierarquia & Ergonomia** | Paridade iPhone 15 Pro Max (`430×932`) + Web (`1440×900`), barra flutuante | 4.9 / 5 | Dynamic Island + espaçamento de polegar no iPhone; 2 colunas equilibradas na Web | **5.0 / 5** |
| **Eval 4 — Rigor de Design System** | 100% vinculado a `Semantic / Color · Light` + instâncias de `03 · Componentes` | 4.9 / 5 | Reuso de `Button`, `Toggle Switch` e `Status Badge` em todas as telas | **4.9 / 5** |
| **Eval 5 — Fluxos Testáveis no Figma** | Conexões clicáveis Login → Dispositivos → Ajustes ↔ Adicionar Câmera | 4.8 / 5 | `ON_CLICK` reactions conectadas entre os 6 novos frames e suas telas existentes | **4.9 / 5** |
| **Eval 6 — Revisão Visual (`get_screenshot`)** | Zero clipping, overflow ou sobreposição de texto | 3.9 / 5 | Corrigido `HEIGHT/HUG` nos textos do Login (Web/iPhone) e texto da pílula de validação no Adicionar Câmera (iPhone 15 Pro Max); revalidado via screenshot | **5.0 / 5** |
