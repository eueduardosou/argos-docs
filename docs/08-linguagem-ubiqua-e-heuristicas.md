# 08 — Linguagem do dia a dia e Heurísticas de Design

O app é para quem mora na casa, não para engenheiros. **Regra de ouro: nenhuma tela mostra sigla, código ou termo de rede.** Detalhes técnicos existem só na engenharia (docs 00–06).

## 1. Glossário (linguagem ubíqua)

| Conceito técnico (nunca na tela) | Como falamos no app |
| --- | --- |
| Live view / stream | **Ao vivo** |
| Timeline de eventos IA / YOLO / Gemini | **Histórico** de **alertas**, com um **resumo** em uma frase |
| Detecção `person` / `pet` | **Pessoa** / **Pet** |
| PTZ | **Mover câmera** |
| Presets | **Posições salvas** |
| Auto-cruise | **Patrulha automática** |
| Snapshot | **Foto** |
| Clipe 15s com pré-buffer | **Gravar** (guarda 5 s antes e 10 s depois) |
| Intercom / talkback | **Falar** |
| Night mode | **Visão noturna** |
| Flip / mirror | **Virar imagem** / **Espelhar imagem** |
| Motion detection | **Avisar sobre movimento** |
| Web Push | **Avisos no celular** |
| Relay / P2P / FPS | "**Conexão lenta**" só quando atrapalhar; nunca números |
| Offline | **Sem conexão** + botão **Tentar de novo** |
| Settings | **Ajustes** |
| Multi-camera Hub / Camera Profile | **Minhas câmeras** / **Adicionar câmera** |
| ONVIF / RTSP / TUTK / go2rtc stream | **Tipo de câmera** (Motorola, Câmera IP / Rede, Marca conhecida) — nunca expor siglas técnicas na tela principal |
| Signed URL / GCS Bucket Snapshot | **Foto do alerta** |
| Web Share API / File System Access | **Salvar no celular** / **Salvar foto** / **Salvar vídeo** |
| Firebase Auth + Allowlist | **Entrar com Google** / **Entrar com Apple** ("Acesso familiar" — sem textos longos) |
| WebRTC / MSE / TTFF / Transcode | Automático e invisível — na tela aparece apenas **Ao vivo** ou **Reconectando…** |
| Identidade do app (ex-MotoCam) | **Argos** — *"Sua casa sob olhar atento."* (ícone arquitetônico monoline "A" + ponto focal azul) |
| Onboarding / Provisionamento | **Sincronizando [Câmera]…** → **[Câmera] conectada!** (transição animada contínua, zero cards internos) |

Mensagens sempre dizem **o que aconteceu** e **o que fazer**: "Câmera sem conexão. Verifique se ela está ligada e no Wi-Fi."

## 2. Heurísticas de Nielsen aplicadas

1. **Visibilidade do estado:** linha de status sob o nome ("Ao vivo agora", "Reconectando…"), selo no vídeo e sirene com borda vermelha.
2. **Linguagem do usuário:** glossário acima.
3. **Controle e liberdade:** soltar o botão de falar para; sirene com botão "Desligar" sempre visível; fechar com X, Esc, arrastar ou tocar fora.
4. **Consistência:** mesmo ícone + mesmo rótulo em toda a tela; 3 abas fixas (Ao vivo, Histórico, Ajustes).
5. **Prevenção de erros:** salvar posição exige segurar 0,7 s (toque comum só vai até a posição).
6. **Reconhecimento > memória:** ícone sempre com texto embaixo; miniatura em cada alerta.
7. **Flexibilidade:** setas do teclado movem a câmera; segurar para salvar é atalho de especialista.
8. **Design minimalista:** vídeo em destaque, 4 ações principais; o resto fica em Ajustes.
9. **Ajudar a se recuperar de erros:** mensagens com ação ("Tentar de novo").
10. **Ajuda:** textos de apoio curtos sob os títulos ("Segure para salvar a posição atual").

## 3. Referências de mercado

- **Google Nest / Home:** vídeo no topo, histórico em linha do tempo, poucas ações.
- **Ring / Wyze:** barra de ações redondas com rótulo (Falar, Foto, Gravar, Sirene) logo abaixo do vídeo.
- **Apple Home:** Ajustes em listas agrupadas, interruptores grandes.
- **UniFi Protect:** alertas com miniatura, tipo (pessoa/pet) e horário.

## 4. Apple HIG — Interação Direta no Viewport (Nunca Esconder o Vídeo)

Seguindo os princípios de **Deference (Deferência)** e **Direct Manipulation (Manipulação Direta)** do Apple Human Interface Guidelines (*Apple Home / Liquid Glass*):
- **Toggles dentro do viewport da câmera:** cápsula translúcida (*Liquid Glass*, `backdrop-filter: blur(24px) saturate(180%)`) no topo direito do vídeo com **Som**, **Visão noturna** e **Ajustes da imagem**.
- **Inspetor flutuante não-modal (zero escurecimento da tela):** ao abrir *Ajustes da imagem* (*Visão noturna*, *Virar imagem*, *Espelhar imagem*, *Patrulha automática*, *Setas na imagem* e *Qualidade*), o painel abre de forma não-modal no canto do viewport (no desktop) ou imediatamente abaixo do vídeo (no celular estreito), **sem backdrop escuro** — permitindo ver a mudança ao vivo na câmera no exato instante em que o interruptor é acionado.
- **Manipulação direta na imagem:** arrastar o dedo/mouse diretamente sobre o vídeo ou tocar nas setas translúcidas nas bordas move a câmera sem sair do vídeo.

## 5. Estrutura de telas

- **Celular:** vídeo com toggles no viewport + barra de ações redondas (*Falar, Foto, Gravar, Sirene*) + *Posições salvas* + barra de abas fixa embaixo (polegar alcança).
- **Computador:** menu lateral estreito à esquerda; vídeo grande com HUD *Liquid Glass* + *Posições salvas* e *Mover câmera* ao lado.
- Alvos de toque ≥ 44 px, texto base 16 px, contraste AA (Lighthouse Accessibility 100/100).
