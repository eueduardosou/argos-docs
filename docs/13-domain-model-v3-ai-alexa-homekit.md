# 13 — Domain Model v3: IA Híbrida (Pessoas & Pets), Alexa Real e Apple HomeKit (Scrypted)

Especificação gerada a partir do `/grill-with-docs` definindo a arquitetura real (zero mocks) para detecção inteligente de pessoas e pets via **Gemini Flash Vision**, integração **Amazon Alexa** (100% nuvem) e **Apple HomeKit Secure Video (HKSV)** via **Scrypted** na rede local do Mac (conversando via mDNS com a Apple TV).

---

## 1. Arquitetura Ponta a Ponta

```mermaid
flowchart LR
  CAM["MDY2500 (1080p H.264)"] -->|"TUTK P2P/Relay"| BR["TUTK Bridge (Python)"]
  BR -->|"RTSP TCP :8554"| GO["go2rtc"]
  BR -->|"1. Gate Movimento (IDR > 30%)"| AI["AiVisionClassifier (Gemini 2.5 Flash)"]
  AI -->|"2. JSON {labels, confidence, summary}"| API[".NET 9 API (/internal/webhooks/ai-event)"]
  AI -->|"Web Push VAPID"| PWA["MotoCam Studio PWA"]
  GO -->|"RTSP :8554"| SCR["Scrypted (Docker Mac LAN, host mDNS)"]
  SCR -->|"HAP / HKSV (mDNS LAN)"| ATV["Apple TV (Hub HomeKit) + App Casa"]
  GO -->|"RTSPS TLS"| ALX["Alexa Smart Home Skill (AWS Lambda)"]
  ALX -->|"CameraStream + MotionSensor"| ECHO["Echo Show / App Alexa"]
```

---

## 2. Pipeline de IA Híbrida (Custo ~$0)

1. **Gate 1 — Filtro de Movimento Local (`$0`):**
   - Monitora saltos de tamanho em keyframes H.264 IDR (`ratio > 1.30`) com cooldown configurável (`45s`).
   - Evita chamar a API de visão quando a cena está parada.
2. **Gate 2 — Classificação Semântica (`Gemini 2.5 Flash`):**
   - Envia `latest_snapshot.jpg` (~60 KB) em Base64 para `generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` com `responseMimeType: "application/json"`.
   - Schema de resposta estrito:
     ```json
     {
       "labels": ["person", "pet"],
       "confidence": 0.92,
       "summary": "Uma pessoa entrou na sala carregando uma mochila."
     }
     ```
   - Respeita as preferências do usuário (`ai_enabled`, `alert_people`, `alert_pets`).
   - Grava automaticamente um clipe MP4 de 15 s, persiste o evento (com `id`, `labels`, `confidence`, `summary`, `clip_name`, `created_at`) e dispara notificação Web Push.
3. **Teste Sob Demanda (`POST /api/ai/analyze`):**
   - Permite testar a IA em 1 clique direto na aba **Histórico** do app, analisando o snapshot atual da câmera imediatamente.

---

## 3. Apple HomeKit Secure Video via Scrypted (Rede Local do Mac)

- **Arquivo:** `infra/homekit/docker-compose.scrypted.yml`
- **Por que no Mac (LAN):** O Apple HomeKit (HAP) exige multicast mDNS (`UDP 5353`) na mesma rede Wi-Fi da **Apple TV (Hub HomeKit)**.
- **Fluxo de configuração após subir o container:**
  1. Abrir `http://127.0.0.1:11080` (ou `https://localhost:10443`).
  2. Instalar plugins **RTSP Camera Plugin** e **HomeKit**.
  3. Adicionar câmera RTSP apontando para `rtsp://127.0.0.1:8554/mdy2500` (local) ou para o RTSP autenticado da VM GCP quando em nuvem.
  4. Ativar a extensão **HomeKit** na câmera e escanear o **QR Code** no app **Casa** do iPhone (a Apple TV assume automaticamente como Hub para acesso remoto e gravação **HKSV no iCloud+**).

---

## 4. Amazon Alexa Smart Home Skill (100% Nuvem)

- **Diretivas suportadas em `alexa-skill/index.mjs`:**
  - `Alexa.Discovery` → anuncia `Alexa.CameraStreamController` (`1920×1080`, H.264/AAC, RTSP) + `Alexa.MotionSensor` (`proactivelyReported: true` para rotinas Alexa quando pessoa/pet for detectado).
  - `Alexa.CameraStreamController.InitializeCameraStreams` → devolve o stream RTSPS TLS da câmera.
  - `Alexa.ReportState` → reporta conectividade e estado do sensor de movimento.
- **Passos para vincular na sua conta Amazon (após deploy em produção):**
  1. Criar uma **Smart Home Skill** em `developer.amazon.com/alexa/console/ask`.
  2. Configurar **Account Linking** com **Login with Amazon (LWA)** gratuito.
  3. Fazer deploy de `alexa-skill/index.mjs` em um **AWS Lambda** (Node.js 20, região `us-east-1`, gratuito no Always Free Tier) com `MOTOCAM_API_URL` e `ALEXA_SKILL_SECRET`.
  4. Ativar a skill no app Alexa → *"Alexa, descubra meus dispositivos"* → *"Alexa, mostre a Câmera apto 203"*.
