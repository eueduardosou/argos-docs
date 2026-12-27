# 11 — Troubleshooting & Lições Aprendidas (Post-Mortem Real)

Registro de todos os problemas reais encontrados durante a construção, engenharia reversa, tuning de vídeo, design mobile e deploy do **MotoCam Studio** — com causa raiz e solução exata para consulta rápida.

---

## 1. Câmera travada em `480×272 @ 0.6 fps` (Modo Preview)
- **Sintoma:** Imagem extremamente borrada e travando a menos de 1 quadro por segundo, parecida com a miniatura da tela inicial do app original.
- **Causa raiz:** Estávamos enviando `IOTYPE_VTECH_IS_LIVE_SHOW_REQ (0x719)` com payload `(0, 1)`. Ao desmontar `LiveViewNewActivity::quit` no `classes.dex`, descobrimos que `(0, 1)` significa **sair do Live View**; entrar/manter Live View exige **`(0, 0)`**. Além disso, na `MDY2500`, `quality=0` é `1920×1080` e `quality=1` é `1280×720`.
- **Solução:** Alterar `0x719` para `struct.pack("<II", 0, 0)` na conexão e `0x320` para `quality=0` (1080p). Resultado: **`1920×1080 @ 12.5 fps`**.

## 2. Vídeo aparecendo como `128×96` ou falhando no primeiro arranque em 1080p
- **Sintoma:** FFmpeg emitia `non-existing PPS 0 referenced`, `unspecified pixel format`, `dimensions not set` e o browser recebia um fMP4 de `128×96`.
- **Causa raiz:**
  1. Frames P estavam sendo enviados ao FFmpeg antes do primeiro Keyframe (IDR com SPS/PPS).
  2. `-probesize 16384` (16 KB) era menor que um único keyframe 1080p (~40 KB).
- **Solução:** Aguardar `flags == 1` (`self._seen_keyframe = True`) antes de enviar bytes ao FFmpeg e aumentar para `-probesize 131072 -analyzeduration 500000`.

## 3. Vídeo não carregava no iPhone (iOS Safari)
- **Sintoma:** Funcionava no Chrome Desktop, mas ficava tela preta/sem imagem no iPhone.
- **Causa raiz:** iOS Safari usa `ManagedMediaSource` (em vez de `MediaSource`) e bloqueia reprodução se `video.disableRemotePlayback = true` não for setado **antes** de `video.src = URL.createObjectURL(ms)` ou se o vídeo tentar dar autoplay com áudio habilitado.
- **Solução:** Suportar `window.MediaSource ?? window.ManagedMediaSource`, setar `video.disableRemotePlayback = true` antes de `src`, iniciar mutado (`muted`, `autoplay`, `playsinline`) e fazer live-edge chasing `< 160ms`.

## 4. Painel `Imagem` cortado e sem rolagem no iPhone Pro Max
- **Sintoma:** Ao tocar no botão `Imagem` no iPhone Pro Max, o painel abria por cima do vídeo e ficava cortado sem permitir rolar até os controles inferiores.
- **Causa raiz:** `<aside id="vp-inspector">` estava aninhado dentro de `<div class="video">` que possui `overflow: clip; touch-action: none` (para suportar drag-to-pan sem rolar a página).
- **Solução:** Mover `<aside id="vp-inspector">` para fora de `.video` (irmão dentro de `.video-shell`). No desktop (`> 640px`) continua flutuando em glassmorphism; no mobile (`≤ 640px`) renderiza no fluxo normal diretamente abaixo do vídeo, 100% visível e clicável.

## 5. `dlopen failed: library "libstdc++.so" not found` no Container Termux
- **Sintoma:** Python `ctypes.CDLL("/opt/tutk/libTUTKGlobalAPIs.so")` falhava ao carregar dependências C++.
- **Causa raiz:** Bibliotecas TUTK Android linkam contra `libstdc++.so`, enquanto o Termux moderno fornece `libc++_shared.so`; além disso, o `/entrypoint.sh` do Termux limpa `LD_LIBRARY_PATH`.
- **Solução:** Criar symlink `ln -sf .../libc++_shared.so .../libstdc++.so` no Dockerfile e passar `LD_LIBRARY_PATH=/opt/tutk:/data/data/com.termux/files/usr/lib` diretamente no `CMD`.

## 6. Cloud Build `.NET 9` falhando por causa de `bin/` e `obj/` locais
- **Sintoma:** `gcloud builds submit services/api-dotnet` falhava com erros de caminho/SDK.
- **Causa raiz:** O tarball enviado ao Cloud Build incluía `bin/` e `obj/` compilados localmente no macOS.
- **Solução:** Criar `services/api-dotnet/.dockerignore` ignorando `bin/` e `obj/`.

## 7. Terraform `google_billing_budget` retornando HTTP 400
- **Sintoma:** `terraform apply` falhava ao criar o Budget Cap de $300.
- **Causa raiz:** A API de Billing Budget exige `projects/<PROJECT_NUMBER>` (não `project_id`) em `budget_filter.projects` e rejeita `currency_code = "USD"` quando a conta de faturamento é em `BRL`.
- **Solução:** Usar `data "google_project" "current" {}` (`projects/${data.google_project.current.number}`) e omitir `currency_code` para herdar a moeda nativa da conta.

## 8. `firebase deploy` subindo sem `config.json` após `npm run build`
- **Sintoma:** PWA em produção dava 404 em `/config.json` e tentava conectar em `127.0.0.1:8000`.
- **Causa raiz:** `ng build` limpa `dist/web-angular/browser/` a cada compilação, e `config.json` (que contém o `apiToken`) não fica commitado no Git por segurança.
- **Solução:** Sempre gerar `dist/web-angular/browser/config.json` a partir do Secret Manager (`api-access-token`) imediatamente antes de rodar `firebase deploy --only hosting`.

## 9. Conflito de sessão única na `MDY2500`
- **Sintoma:** Quando o bridge local (Docker no Mac) e o bridge da VM GCP rodavam simultaneamente, o stream alternava ou caía.
- **Causa raiz:** O firmware da `MDY2500` prioriza uma única sessão ativa de controle/vídeo por vez.
- **Solução:** Parar o container local (`docker compose down`) sempre que subir ou testar a VM em produção (e vice-versa).
