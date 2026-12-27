# 06 — Bibliotecas Proprietárias ThroughTek (TUTK) e Isolamento ARM64

Este documento explica em detalhes **o que são** as bibliotecas `.so` extraídas do aplicativo `hellosecurity-DIY`, **quem realmente as fabrica**, **por que somos obrigados a usá-las** e como as isolamos arquiteturalmente do restante do projeto.

---

## 1. De Onde Vêm Essas Bibliotecas? (Motorola vs. VTech vs. ThroughTek)
Apesar de o produto ser vendido com a marca **Motorola (`MDY2500`)** e o app se chamar `hellosecurity-DIY`, a engenharia reversa revelou uma cadeia OEM clássica de IoT:
1. **Motorola / MDX:** licenciamento da marca e portal de contas (`vsaas.mdx-motorolasecurity.com`).
2. **VTech:** fabricante OEM do hardware/firmware (como provado na resposta real `DEVINFO`: `model='MDY2500'`, `vendor='vtech'`, `version=2.0.7.9`).
3. **ThroughTek (TUTK — plataforma Kalay):** empresa taiwanesa fornecedora do **SDK P2P** embarcado tanto no firmware da câmera quanto no aplicativo mobile (usada também por marcas como Wyze, VTech e Bambu Lab).

Ou seja, **as bibliotecas não foram feitas do zero pela Motorola** — elas são o SDK oficial compilado da **ThroughTek (Kalay / IOTC)**.

---

## 2. O Que é Cada Arquivo `.so` Extraído do APK (`lib/arm64-v8a/`)?
Arquivos `.so` (*Shared Objects*) são bibliotecas nativas compiladas em C/C++ para Linux/Android — o equivalente exato às `.dll` no Windows ou `.dylib` no macOS.

Do APK `hellosecurity-diy-1-0-0-7.apk`, precisamos de **apenas 3 arquivos**:

| Arquivo | Tamanho | Função Exata |
| --- | --- | --- |
| **`libTUTKGlobalAPIs.so`** | ~3,2 MB | **Núcleo do SDK e Licenciamento:** valida a *License Key* oficial da VTech/Motorola (`TUTK_SDK_Set_License_Key`, que descriptografamos via AES-GCM de `InitCamActivity`), gerencia criptografia base e regiões dos servidores globais da Kalay. |
| **`libIOTCAPIs.so`** | ~264 KB (`v3.4.4.0` / `0x3040400`) | **Camada de Rede P2P (`IOTC` = *Internet of Things Cloud*):** faz o **UDP Hole Punching (NAT Traversal)**. Como a câmera está atrás do roteador Wi-Fi da sua casa sem portas abertas, tanto a câmera quanto nosso servidor contatam os *Master Servers* da ThroughTek usando o **UID de 20 caracteres** (`G2FR...`), trocam seus IPs/portas UDP públicas e abrem um túnel UDP direto (`mode=0` P2P direto, `mode=2` LAN direta ou `mode=1` Relay quando o NAT bloqueia). |
| **`libAVAPIs.so`** | ~247 KB | **Camada de Áudio, Vídeo e Controle (`AVAPI`):** roda *dentro* do túnel aberto pelo `IOTC`. Faz login na câmera (`avClientStart2` com `admin` + senha obtida na API VSaaS), envia/recebe comandos binários (`avSendIOCtrl`/`avRecvIOCtrl` — PTZ `0x1001`, Sirene `0x745`, Qualidade `0x320`, `DEVINFO` `0x330`), remonta quadros H.264 com retransmissão de pacotes perdidos (`avRecvFrameData2` com `bResend=1`) e trafega áudio nos dois sentidos (`avRecvAudioData` / `avSendAudioData`). |

> **O que descartamos do APK:** o aplicativo original traz outras bibliotecas pesadas (`libtutk_ffmpeg.so`, `libMediaConvert.so`, `libLocalRecorder.so`, `libRDTAPIs.so`, `libP2PTunnelAPIs.so`). Nós **não** usamos nenhuma delas — substituímos por `ffmpeg` moderno e `go2rtc`.

---

## 3. Por Que Somos Obrigados a Usá-las?
Existem 3 motivos técnicos objetivos (todos comprovados nos nossos testes ao vivo):

1. **Zero portas abertas na câmera:**
   O scan de 47 portas TCP diretamente no IP local da câmera (`192.168.31.131`) retornou **0 portas abertas** — o firmware `2.0.7.9` **não possui** servidor RTSP (`554`), ONVIF (`8899`) nem HTTP (`80`/`8080`). A única interface de comunicação da câmera é o cliente/daemon proprietário da ThroughTek.
2. **Protocolo fechado, criptografado e atrelado à License Key:**
   O protocolo UDP da Kalay não é público. Os pacotes são ofuscados/criptografados e exigem handshake assinado com a *License Key* da fabricante (`AQAAA...`). Quando testamos a biblioteca genérica do `wyze-bridge` (outra versão/licença do mesmo SDK), a conexão deu timeout; já com as 3 `.so` originais + a *License Key* descriptografada do APK, a câmera respondeu imediatamente.
3. **Única alternativa seria modificar o hardware fisicamente:**
   Para eliminar o protocolo TUTK completamente, seria preciso abrir a carcaça da câmera, soldar fios na porta serial UART/memória Flash SPI e instalar um firmware customizado — o que traz risco alto de inutilizar ("brickar") o aparelho e perder os drivers proprietários dos motores PTZ e da sirene.

---

## 4. Por Que Exigem VM ARM64 + Container Android Bionic (`termux-docker`)?
- As 3 bibliotecas foram compiladas para processadores **ARM 64-bit (`arm64-v8a`)** e linkadas contra a biblioteca C padrão do Android (**Bionic `libc.so`**), cuja interface binária (ABI) é incompatível com a `glibc` de distribuições Linux comuns (Ubuntu/Debian).
- Ao rodar o microserviço Python dentro da imagem `termux/termux-docker:aarch64` em um host **ARM64** (VM `t2a-standard-1` no Google Cloud ou seu Mac Apple Silicon), o sistema fornece o ambiente **Android Bionic nativo** que as `.so` esperam — com **100% de velocidade nativa**, sem nenhuma emulação QEMU.

---

## 5. Padrão de Arquitetura: *Anti-Corruption Layer (ACL)*
Para impedir que código binário proprietário "contamine" o restante da nossa aplicação, aplicamos o padrão **Anti-Corruption Layer (ACL)** (Adaptador selado):

```mermaid
flowchart LR
    subgraph Sealed["Fronteira Selada (1 container ARM64)"]
        SO["libTUTKGlobalAPIs.so\nlibIOTCAPIs.so\nlibAVAPIs.so"]
        Py["Python TUTK Bridge\n(Adapter)"]
        Go2RTC["go2rtc"]
        SO <--> Py
        Py -->|H.264 + Áudio padrão| Go2RTC
    end

    subgraph Clean["Arquitetura 100% Moderna e Padronizada"]
        DotNet["API .NET 9\n(OpenAPI 3.1 / REST)"]
        Ang["Angular 21 PWA\n(Zoneless + WebRTC / MSE)"]
        Alexa["Alexa Skill\n(RTSPS)"]
    end

    Py <-->|HTTPS JSON interno| DotNet
    DotNet <-->|REST / OpenAPI| Ang
    Go2RTC -->|WebRTC / MSE WSS| Ang
    Go2RTC -->|RTSPS| Alexa
```

**Resultado:** toda a complexidade proprietária fica trancada em um único container mínimo. Do lado de fora dele, **.NET 9**, **Angular 21** e **Alexa** falam exclusivamente protocolos abertos e modernos (**REST/OpenAPI, WebRTC, MSE e RTSPS**).
