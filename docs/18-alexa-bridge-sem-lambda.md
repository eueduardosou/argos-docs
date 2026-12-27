# 18 — Integração Alexa Sem Lambda: Bridges Prontos (Scrypted, Home Assistant + go2rtc & Monocle Gateway)

Para uso pessoal/residencial, manter uma **Alexa Smart Home Skill própria com AWS Lambda + Account Linking OAuth** adiciona atrito operacional desnecessário. Esta especificação documenta a **Opção 2 (recomendada para uso próprio)**: usar um **Bridge com Skill oficial pronta na Alexa** consumindo o stream RTSP já retransmitido pelo **`go2rtc`** do Argos.

---

## 1. Arquitetura em Paralelo (Zero Sobrecarga na Câmera)

```mermaid
flowchart LR
    CAM["Câmera Física\n(MDY2500 / Tapo / Intelbras)"] -->|"1 única conexão"| GO["go2rtc (Argos Hub)\n• WebRTC / MSE → PWA Argos\n• RTSP 127.0.0.1:8554/mdy2500"]
    GO -->|"WebRTC / WSS"| PWA["Argos PWA\n(iPhone / Web)"]
    GO -->|"RTSP local"| BR["Bridge Alexa Pronto\n(Scrypted · Home Assistant · Monocle)"]
    BR -->|"Skill oficial Alexa\n(Zero AWS Lambda)"| ALEXA["Amazon Alexa\n(Echo Show / Fire TV)"]
```

**Vantagem crítica:** o **`go2rtc`** faz fan-out do bitstream H.264 (`-c:v copy`). Tanto o **Argos PWA** quanto a **Alexa** consomem a mesma câmera em paralelo sem abrir uma segunda sessão na câmera original.

---

## 2. Comparativo das 2 Opções Prontas

| Opção | Como funciona | Prós | Quando escolher |
| --- | --- | --- | --- |
| **Scrypted** *(já ativo em `infra/homekit/`)* ou **Home Assistant + go2rtc + Nabu Casa** | Aponta a URL RTSP/ONVIF (`rtsp://127.0.0.1:8554/mdy2500`) para o Scrypted ou Home Assistant e ativa a integração/Skill oficial Alexa. | Já unifica **Apple HomeKit + Google Home + Alexa** num único hub; zero código Lambda. | Melhor opção se você já usa **Scrypted** (`http://127.0.0.1:11080`) ou **Home Assistant**. |
| **Monocle + Monocle Gateway** (`infra/alexa-monocle/docker-compose.yml`) | Roda o container `monoclecam/monocle-gateway` na LAN (Docker/PC/Raspberry Pi), cadastra a URL RTSP no portal Monocle e ativa a Skill oficial **Monocle** na Alexa. | **100% gratuito**, leve e focado exclusivamente em exibir câmeras RTSP na Echo Show / Fire TV. | Melhor opção se você quer só Alexa RTSP com custo **$0** e setup em 5 minutos. |

---

## 3. Passo a Passo Rápido — Monocle Gateway (Docker)

1. Crie uma conta gratuita em `portal.monoclecam.com`, gere seu `monocle.token` e salve em `infra/alexa-monocle/monocle.token`.
2. Cadastre a câmera no portal Monocle apontando para a URL RTSP do `go2rtc` na LAN (ex.: `rtsp://<IP_DA_LAN>:8554/mdy2500`) com tag `@tunnel` (ou `@proxy`).
3. Suba o gateway local:
   ```bash
   cd infra/alexa-monocle
   docker compose up -d
   ```
4. No app da Alexa, ative a Skill oficial **Monocle**, faça login e peça: *"Alexa, descubra dispositivos"* → *"Alexa, mostre Câmera Sala"*.

> **Alternativa Scrypted (já instalado em `infra/homekit/`):** acesse `https://localhost:10443`, adicione o plugin **Alexa** no Scrypted e vincule a câmera RTSP `rtsp://127.0.0.1:8554/mdy2500` já configurada para o HomeKit.
