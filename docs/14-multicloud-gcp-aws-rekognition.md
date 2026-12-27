# 14 — Arquitetura Multi-Cloud (GCP + AWS Rekognition), FinOps e Automação Segura

Este capítulo cataloga toda a jornada multi-cloud que integrou **Google Cloud Platform (`motocam-studio-203`)** e **Amazon Web Services (`086046210989`, `us-east-2`)** para entregar detecção inteligente de **Pessoas e Pets** em tempo real usando **Amazon Rekognition** com assinatura **AWS SigV4 zero-dependência** e controles estritos de custo.

---

## 1. Por que Multi-Cloud (GCP + AWS)?

```mermaid
flowchart LR
  CAM["MDY2500 (1080p H.264)"] -->|"TUTK P2P/Relay"| VM["GCP VM ARM64 (t2a-standard-1)"]
  VM -->|"RTSP/MSE + Caddy TLS"| PWA["Firebase Hosting (Angular 21 PWA)"]
  VM -->|"HTTPS + AWS SigV4 (DetectLabels)"| REK["AWS Rekognition (us-east-2)"]
  REK -->|"Labels + Contagem + Confiança"| VM
  VM -->|"Webhook X-Bridge-Secret"| CR["GCP Cloud Run (.NET 9 API)"]
  VM -->|"RTSPS TLS :8322 (Let's Encrypt)"| ALX["AWS Lambda (Alexa Skill)"]
  VM -->|"RTSP (LAN)"| SCR["Scrypted (Mac LAN → Apple TV HKSV)"]
```

### Decisão Técnica (Por que Amazon Rekognition em vez de Gemini API?)
1. **Descoberta de Faturamento:** Créditos Free Trial do GCP cobrem Compute Engine, Cloud Run, Secret Manager e Cloud Monitoring, mas a API do Google AI Studio (`generativelanguage.googleapis.com`) exige créditos pré-pagos separados (`HTTP 402`).
2. **Validação na AWS (`us-east-2`):** Na nova conta AWS, testamos tanto **Amazon Bedrock (`us.amazon.nova-lite-v1:0`)** quanto **Amazon Rekognition (`us-east-2`)** — ambos liberados e cobertos pelos créditos AWS + Free Tier.
3. **Escolha pelo Amazon Rekognition (`DetectLabels`):**
   - Especializado em visão computacional para câmeras de segurança (~200 ms de latência).
   - Retorna **labels estruturados + contagem exata de instâncias (`Instances`) + nível de confiança** (`Person`, `Dog`, `Cat`, `Pet`, objetos da cena).
   - **Custo:** 1.000 imagens grátis/mês no Free Tier, depois `$0,001` por imagem (até 50.000 análises dentro do orçamento de `$50/mês`).

---

## 2. Segurança: Princípio do Menor Privilégio (IAM + Secret Manager)

Nunca colocamos chaves administrativas na VM do GCP. O fluxo adotado foi:
1. **Usuário CLI (`motocam-cli`):** usado apenas no Mac local (`~/.aws/credentials`, `chmod 600`, CSV apagado após importação).
2. **Usuário dedicado de produção (`motocam-rekognition`):** possui **uma única inline policy** (`RekognitionDetectLabelsOnly`) permitindo exclusivamente `rekognition:DetectLabels`:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["rekognition:DetectLabels"], "Resource": "*" }
     ]
   }
   ```
3. **Armazenamento no GCP Secret Manager:**
   - `aws-rekognition-access-key` e `aws-rekognition-secret-key` guardados no GCP Secret Manager com IAM binding para a Service Account do Cloud Run, e injetados via `stdin` (nunca via argumentos de linha de comando) no `.env` da VM ARM64.

---

## 3. AWS SigV4 Zero-Dependência em Python (`ai_vision.py`)

Como o bridge roda dentro de `termux/termux-docker:aarch64` (onde instalar `boto3` + `botocore` adicionaria ~80 MB e dependências pesadas), implementamos a assinatura **AWS Signature Version 4 (HMAC-SHA256)** diretamente com a biblioteca padrão (`hashlib`, `hmac`, `urllib.request`, `ssl`) em `services/tutk-bridge-python/ai_vision.py`:

- Endpoint: `https://rekognition.us-east-2.amazonaws.com/`
- Header alvo: `X-Amz-Target: RekognitionService.DetectLabels`
- Content-Type: `application/x-amz-json-1.1`
- CA Bundle Termux: `/data/data/com.termux/files/usr/etc/tls/cert.pem`
- **Pós-processamento semântico em PT-BR:**
  - Mapeia `Person`/`Human` → `person` (com contagem: *"1 pessoa"* / *"2 pessoas detectadas"*).
  - Mapeia `Dog`/`Cat`/`Pet` → `pet` (distinguindo *"Cachorro detectado"* vs *"Gato detectado"*).
  - Se a cena estiver sem pessoas/pets, resume os 3 principais objetos (*"Cena tranquila (Kitchen 95%, Refrigerator 92%)..."*).

---

## 4. FinOps Multi-Cloud (Limites de Gasto Ativos)

| Nuvem | Orçamento Configurado | Alertas | Proteções Extras |
|---|---|---|---|
| **Google Cloud (`motocam-studio-203`)** | **300** (moeda da conta, créditos trial) | 25%, 50%, 80%, 100% | Cloud Run `min=0, max=1, 512Mi`; Artifact Registry keep-2; GCS lifecycle 30 dias; Ops Agent Free Tier |
| **AWS (`086046210989`)** | **`MotoCam-Max-50-USD` ($50/mês)** | 25%, 50%, 80%, 100% + Forecast 100% | Rekognition Free Tier (1.000 imgs/mês); Gate de movimento local (cooldown 60s) evita chamadas ociosas |

---

## 5. Status da Alexa Smart Home & Aprendizado sobre SCP de Regiões

- **Skill `MotoCam Studio`** (`amzn1.ask.skill.eb4d7959-5906-46a1-80de-e51559b662ef`) + **Login with Amazon (LWA)** + **RTSPS TLS (`104-155-164-177.nip.io:8322`)** + **Lambda `motocam-alexa-skill`** já estão construídos e validados.
- **Aprendizado prático:** Contas AWS Free Plan possuem uma **Service Control Policy (SCP)** restringindo Lambda a uma única região (`us-east-2`), enquanto a Alexa Smart Home exige `us-east-1`, `us-west-2` ou `eu-west-1`. Assim que a conta fizer upgrade para o Paid Plan, basta rodar:
  ```bash
  AWS_REGION=us-east-1 ALEXA_SKILL_ID="amzn1.ask.skill.eb4d7959-5906-46a1-80de-e51559b662ef" ./alexa-skill/deploy-lambda.sh
  ```
