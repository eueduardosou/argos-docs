# 10 — VM ARM64, Deploy em Produção, Hard Caps e Observabilidade no GCP

Este guia documenta a infraestrutura real em produção no projeto GCP **`motocam-studio-203`**, incluindo a criação da VM ARM64 para rodar bibliotecas Android nativas, automação de deploy, limites de custo (Hard Caps) e observabilidade remota dentro do Free Tier.

---

## 1. Topologia de Produção

| Camada | Serviço GCP | Especificação | URL / Endereço |
|---|---|---|---|
| **Frontend PWA** | Firebase Hosting | Angular 21 Zoneless (`77.86 kB` transfer) | `https://motocam-studio-203.web.app` |
| **API Backend** | Cloud Run (`.NET 9`) | `us-central1`, `min=0`, `max=1`, `1 vCPU`, `512Mi` | `https://motocam-api-g7nz2iwuaa-uc.a.run.app` |
| **Bridge TUTK + Vídeo** | Compute Engine ARM64 | `t2a-standard-1` (`us-central1-a`), Ubuntu 24.04 ARM64 | `https://104-155-164-177.nip.io` (`104.155.164.177`) |
| **Segredos** | Secret Manager | `bridge-internal-secret`, `alexa-skill-secret`, `api-access-token` | Injetados em runtime |
| **Imagens Docker** | Artifact Registry | `us-central1-docker.pkg.dev/.../motocam` | Cleanup policy: mantém apenas 2 imagens |
| **Gravações (opcional)** | Cloud Storage (GCS) | Bucket dedicado | Lifecycle: auto-delete após 30 dias |
| **Observabilidade** | Cloud Monitoring + Ops Agent | Dashboard + Uptime Check (5 min) | Free Tier (~$0/mês) |

---

## 2. Por que uma VM ARM64 (`t2a-standard-1`) + Termux Docker?

As bibliotecas proprietárias extraídas do APK (`libTUTKGlobalAPIs.so`, `libIOTCAPIs.so`, `libAVAPIs.so`) são binários **Android AArch64 (ARM64) compilados contra Bionic libc**, não glibc Linux!

1. **Por que ARM64 nativo (`t2a-standard-1`, Ampere Altra)?**
   - Em uma VM `x86_64`, rodar binários ARM64 exigiria emulação `qemu-user-static`, gerando instabilidade em threads UDP/P2P e overhead alto.
   - Na `t2a-standard-1` (ARM64 nativo), o código de máquina executa diretamente no silício — latência mínima e ~2% de CPU.
2. **Por que `termux/termux-docker:aarch64`?**
   - Fornece o linker Android Bionic (`/system/bin/linker64`) e a runtime C++ Android (`libc++_shared.so`) dentro de um container leve.
   - **Truque essencial do Dockerfile:**
     ```dockerfile
     ln -sf /data/data/com.termux/files/usr/lib/libc++_shared.so /data/data/com.termux/files/usr/lib/libstdc++.so
     ```
     E no `CMD`:
     ```dockerfile
     CMD ["bash", "-c", "LD_LIBRARY_PATH=/opt/tutk:/data/data/com.termux/files/usr/lib python3 -u /app/server.py"]
     ```
     *(Necessário porque o `/entrypoint.sh` do Termux sobrescreve `LD_LIBRARY_PATH` se definido apenas via `ENV`.)*
3. **Permissões obrigatórias na VM:**
   - `chmod -R a+rX ~/motocam-bridge/libs` (garante leitura das `.so` pelo usuário interno do container Termux).
   - `chmod 777 ~/motocam-bridge/recordings` (permite escrita de snapshots/clips montados em `./recordings:/app/recordings`).

---

## 3. Stack na VM (`docker-compose.yml` + Caddy TLS + go2rtc)

A VM executa 3 containers em `network_mode: host` (ou rede interna + portas 80/443):
1. **`bridge` (`tutk-bridge-python`):**
   - Mantém sessão persistente TUTK com a `MDY2500` em modo P2P/Relay.
   - Expõe API interna na porta `8000` protegida por header `X-Bridge-Secret` (comparação constante HMAC).
   - Empurra H.264 1080p para `rtsp://127.0.0.1:8554/mdy2500`.
2. **`go2rtc`:**
   - Recebe o stream RTSP e serve WebSocket MSE (`ws://127.0.0.1:1984/api/ws?src=mdy2500`) com suporte simultâneo a múltiplos clientes sem abrir novas sessões na câmera.
3. **`caddy`:**
   - Proxy reverso HTTPS automático com Let's Encrypt usando o domínio DNS dinâmico gratuito `104-155-164-177.nip.io`.
   - Expõe `wss://104-155-164-177.nip.io/api/ws` (stream) e `https://104-155-164-177.nip.io/api/*` (API protegida por segredo, chamada apenas pelo Cloud Run).

---

## 4. Fluxo Completo de Deploy (Reproduzível)

### 4.1 Bridge na VM ARM64
```bash
gcloud compute scp services/tutk-bridge-python/tutk_client.py \
  motocam-bridge-arm64:~/motocam-bridge/tutk_client.py \
  --zone=us-central1-a --project=motocam-studio-203

gcloud compute ssh motocam-bridge-arm64 --zone=us-central1-a --project=motocam-studio-203 \
  --command="cd ~/motocam-bridge && sudo docker compose up -d --build --force-recreate"
```

### 4.2 API `.NET 9` no Cloud Run
```bash
gcloud builds submit services/api-dotnet \
  --tag us-central1-docker.pkg.dev/motocam-studio-203/motocam/api-dotnet:latest \
  --project=motocam-studio-203

gcloud run deploy motocam-api \
  --image us-central1-docker.pkg.dev/motocam-studio-203/motocam/api-dotnet:latest \
  --region us-central1 --project motocam-studio-203 --quiet
```
> **Atenção:** Sempre manter `services/api-dotnet/.dockerignore` contendo `bin/` e `obj/` para evitar que artefatos macOS/arm64 locais quebrem o build Linux no Cloud Build.

### 4.3 Frontend Angular 21 no Firebase Hosting
```bash
npm run build
# Gera dist/web-angular/browser/config.json com apiToken lido do Secret Manager (nunca commitar!)
firebase deploy --only hosting --project motocam-studio-203
```

---

## 5. Proteções de Custo (Hard Caps & FinOps)

Definidas em `infra/terraform/main.tf`:
- **Billing Budget Cap:** Orçamento de `300` (na moeda da conta de faturamento) com alertas automáticos em **25%, 50%, 80% e 100%**.
- **Cloud Run Hard Caps:** `min_instance_count = 0` (escala a zero sem uso), `max_instance_count = 1` (impede explosão de instâncias em caso de loop/DDoS), `cpu = 1`, `memory = 512Mi`, `timeout = 30s`.
- **Artifact Registry Cleanup Policy:** mantém apenas as **2 imagens mais recentes** (`keep-only-2-images`).
- **GCS Lifecycle:** remove gravações automaticamente após **30 dias**.

---

## 6. Observabilidade Mínima Remota (Free Tier ~$0/mês)

Configurada em `infra/monitoring/`:
1. **Google Cloud Ops Agent (`ops-agent-config.yaml`) na VM ARM64:**
   - Coleta métricas de host (`hostmetrics` a cada `60s`): CPU, RAM usada %, Disco usado %, Rede.
   - Filtra logs ruidosos (`HealthCheck`, `OPTIONS /api/`) para manter o volume bem abaixo do limite gratuito de 50 GiB/mês do Cloud Logging.
2. **Dashboard Unificado (`dashboard.json`):**
   - Nome: **MotoCam Studio — VM & Cloud Run**
   - Painéis: CPU da VM, Memória %, Disco %, Tráfego de Rede (Bytes/s enviado/recebido — ideal para monitorar egress do 1080p), Requisições/min e Latência p95 do Cloud Run.
3. **Uptime Check Gratuito (`MotoCam API Health`):**
   - Monitora `https://motocam-api-g7nz2iwuaa-uc.a.run.app/health` a cada 5 minutos (free tier = 1 milhão de execuções/mês).
