---
title: 22 · Evals & Validação Determinística por Etapa
description: Suíte de evals automatizados (E0 a E5), manifesto JSON e runner Node.js para garantir implementação com menor taxa de erro.
---

# Evals de Validação por Etapa — Argos (MotoCam Studio) Angular PWA

Cada etapa da [`SPEC_DETERMINISTICA.md`](/21-spec-deterministica-angular-pwa) (`E0` → `E5`) possui um **Eval Gate automatizado** (`evals.manifest.json` + `run-evals.mjs`) e uma **rubrica comportamental/visual** que deve passar antes de avançar.

## Como executar

```bash
# Validar uma etapa específica (checks estáticos + build + testes)
node evals/run-evals.mjs --stage E0

# Validar apenas checks estáticos/arquivos (sem rodar build/test)
node evals/run-evals.mjs --stage E1 --skip-commands

# Validar todas as etapas de ponta a ponta
node evals/run-evals.mjs --all
```

---

## Rubrica Comportamental & Visual (Playwright / Chrome DevTools MCP)

Além do `run-evals.mjs`, as etapas `E3`, `E4` e `E5` exigem validação nos 3 viewports de referência do Figma:

| Viewport | Dimensão | O que validar |
|---|---|---|
| **iPhone 15 Pro Max** | `430 × 932` | `Floating Pill Nav` (`320×50px`) + `FAB` (`50×50px`) sem overlap; `Video Viewport` 16:9 com `radius: 22px`; `Controles A` com 5 rótulos legíveis (`Falar`, `Tirar foto`, `Gravar`, `Posições`, `Sirene`); `PTZ Pad` (`208×208px`) centralizado. |
| **iPhone Landscape** | `844 × 390` | `/live/fullscreen` ocupa 100% da viewport sem barra de navegação; toque ou `Esc` retorna à tela anterior. |
| **Desktop** | `1440 × 900` | `01/03`: 2 colunas (`video` + painel lateral `292px`); `02 Grade`: grid assimétrico (`2fr 1fr`); `08 Ajustes`: 2 colunas; `Floating Pill Nav` (`410×50px`) centralizado no rodapé. |

### Checklist de Regressão (Bloqueadores)
- [ ] **Seleção persistente:** Trocar câmera em `Grade` → ir para `Única` → redimensionar de `430px` para `1440px` mantém a mesma câmera selecionada.
- [ ] **Hold 2s em Posições:** Segurar slot por `1s` e soltar **cancela** sem disparar `POST /api/ptz { action: 'set_preset' }`; segurar por `2s` dispara `set_preset` e mostra confirmação `"Salva"`.
- [ ] **Gravação:** Clicar em `Gravar` exibe pulso vermelho (`argos-rec-pulse` 2s) e chama `POST /api/recordings/clip?duration_sec=12`.
- [ ] **Acessibilidade & Liquid Glass:**
  - Contraste AA (`>= 4.5:1`) em todos os textos e controles sobre vídeo (`HUD Top`/`Bottom`).
  - Zero `backdrop-filter` aninhado e zero vidro sobre o vídeo ou sobre os cards da lista de gravações.
  - Emulação `prefers-reduced-transparency: reduce` troca superfícies glass por `#ffffff` sólido com borda `--border-strong`.
  - Emulação `prefers-reduced-motion: reduce` zera animações de pulso/transição.
  - Navegação 100% operável por teclado (`Tab`, `Enter`, setas no PTZ, `Escape` em tela cheia e popups).


---

## Manifesto de Evals (`evals/evals.manifest.json`)

```json
{
  "schemaVersion": "1.0.0",
  "project": "argos-motocam-pwa",
  "targetDir": "pwa",
  "stages": {
    "E0": {
      "name": "Bootstrap Angular PWA + Proxy + Manifest",
      "requiredFiles": [
        "pwa/angular.json",
        "pwa/package.json",
        "pwa/proxy.conf.json",
        "pwa/ngsw-config.json",
        "pwa/src/index.html",
        "pwa/src/app/app.routes.ts"
      ],
      "requiredDeps": [
        "@angular/core",
        "@angular/pwa",
        "@angular/service-worker",
        "@angular/cdk",
        "lucide-angular",
        "@fontsource/inter",
        "@fontsource/plus-jakarta-sans"
      ],
      "forbiddenDeps": [
        "tailwindcss",
        "@angular/material",
        "bootstrap"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/index.html",
          "mustContain": ["viewport-fit=cover", "lang=\"pt-BR\""],
          "mustNotContain": ["fonts.googleapis.com", "figma.com/api/mcp/asset"]
        },
        {
          "file": "pwa/proxy.conf.json",
          "mustContain": ["/api", "8000"]
        }
      ],
      "commands": [
        { "id": "e0-build", "cwd": "pwa", "cmd": "npm run build" }
      ]
    },
    "E1": {
      "name": "Design System Tokens + Liquid Glass + 8 Componentes Base",
      "requiredFiles": [
        "pwa/src/styles/tokens.css",
        "pwa/src/styles/liquid-glass.css",
        "pwa/src/styles/motion.css",
        "pwa/src/app/shared/ui/button/argos-button.component.ts",
        "pwa/src/app/shared/ui/toggle/argos-toggle.component.ts",
        "pwa/src/app/shared/ui/camera-pill/argos-camera-pill.component.ts",
        "pwa/src/app/shared/ui/status-badge/argos-status-badge.component.ts",
        "pwa/src/app/shared/ui/ptz-pad/argos-ptz-pad.component.ts",
        "pwa/src/app/shared/ui/preset-chip/argos-preset-chip.component.ts",
        "pwa/src/app/shared/ui/floating-nav/argos-floating-nav.component.ts",
        "pwa/src/app/shared/ui/brand-icon/argos-brand-icon.component.ts"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/styles/tokens.css",
          "mustContain": [
            "--surface-canvas: #f3f4f6",
            "--surface-card: #ffffff",
            "--text-primary: #111827",
            "--accent-primary: #1d4ed8",
            "--status-live: #16a34a",
            "--status-danger: #dc2626",
            "--radius-pill: 999px"
          ]
        },
        {
          "file": "pwa/src/styles/liquid-glass.css",
          "mustContain": [
            ".glass-surface",
            ".glass-pill",
            ".glass-hud",
            ".glass-sheet",
            "backdrop-filter",
            "prefers-reduced-transparency",
            "prefers-reduced-motion"
          ]
        },
        {
          "file": "pwa/src/styles/motion.css",
          "mustContain": ["argos-rec-pulse", "0.28", "2s"]
        }
      ],
      "globalForbiddenRegex": [
        "figma\\.com/api/mcp/asset"
      ],
      "commands": [
        { "id": "e1-build", "cwd": "pwa", "cmd": "npm run build" },
        { "id": "e1-test", "cwd": "pwa", "cmd": "npm test -- --watch=false" }
      ]
    },
    "E2": {
      "name": "Core Layer (Models + API Services + Stream Player + Signal Stores)",
      "requiredFiles": [
        "pwa/src/app/core/models/camera.model.ts",
        "pwa/src/app/core/models/event.model.ts",
        "pwa/src/app/core/models/settings.model.ts",
        "pwa/src/app/core/api/camera-api.service.ts",
        "pwa/src/app/core/api/media-api.service.ts",
        "pwa/src/app/core/api/events-api.service.ts",
        "pwa/src/app/core/api/push-api.service.ts",
        "pwa/src/app/core/stream/stream-player.service.ts",
        "pwa/src/app/core/state/live.store.ts",
        "pwa/src/app/core/state/history.store.ts",
        "pwa/src/app/core/state/settings.store.ts"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/app/core/api/camera-api.service.ts",
          "mustContain": ["/api/status", "/api/ptz", "/api/cruise", "/api/siren", "/api/audio", "/api/talk", "/api/settings"]
        },
        {
          "file": "pwa/src/app/core/api/media-api.service.ts",
          "mustContain": ["/api/snapshot.jpg", "/api/recordings", "/api/recordings/clip"]
        },
        {
          "file": "pwa/src/app/core/api/events-api.service.ts",
          "mustContain": ["/api/events", "/api/ai/analyze"]
        },
        {
          "file": "pwa/src/app/core/stream/stream-player.service.ts",
          "mustContain": ["MediaSource", "stream.m3u8"]
        }
      ],
      "commands": [
        { "id": "e2-build", "cwd": "pwa", "cmd": "npm run build" },
        { "id": "e2-test", "cwd": "pwa", "cmd": "npm test -- --watch=false" }
      ]
    },
    "E3": {
      "name": "Fluxo Ao Vivo (01 Dispositivos, 02 Grade, 03 Controles A, 05 Tela cheia)",
      "requiredFiles": [
        "pwa/src/app/shared/ui/video-viewport/argos-video-viewport.component.ts",
        "pwa/src/app/features/live/live-single.page.ts",
        "pwa/src/app/features/live/live-grid.page.ts",
        "pwa/src/app/features/live/live-fullscreen.page.ts",
        "pwa/src/app/features/live/components/camera-action-bar.component.ts",
        "pwa/src/app/features/live/components/positions-popup.component.ts"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/app/features/live/components/camera-action-bar.component.ts",
          "mustContain": ["Falar", "Tirar foto", "Gravar", "Posições", "Sirene"]
        },
        {
          "file": "pwa/src/app/features/live/components/positions-popup.component.ts",
          "mustContain": ["Porta", "Sala", "Janela", "Cantinho pet", "2000"]
        },
        {
          "file": "pwa/src/app/features/live/live-fullscreen.page.ts",
          "mustContain": ["Escape"]
        }
      ],
      "commands": [
        { "id": "e3-build", "cwd": "pwa", "cmd": "npm run build" },
        { "id": "e3-test", "cwd": "pwa", "cmd": "npm test -- --watch=false" }
      ]
    },
    "E4": {
      "name": "Fluxo Histórico & Alertas (04 Histórico, 09 Detalhe do Alerta)",
      "requiredFiles": [
        "pwa/src/app/features/history/history.page.ts",
        "pwa/src/app/features/history/alert-detail.page.ts"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/app/features/history/history.page.ts",
          "mustContain": ["Histórico", "Tudo", "Pets", "Pessoas", "Salvar vídeo"],
          "mustNotContain": ["glass-surface\" *ngFor", "glass-pill\" *ngFor"]
        }
      ],
      "commands": [
        { "id": "e4-build", "cwd": "pwa", "cmd": "npm run build" },
        { "id": "e4-test", "cwd": "pwa", "cmd": "npm test -- --watch=false" }
      ]
    },
    "E5": {
      "name": "Fluxo Ajustes (08), Web Push, PWA Production Build & A11y",
      "requiredFiles": [
        "pwa/src/app/features/settings/settings.page.ts",
        "pwa/public/manifest.webmanifest"
      ],
      "contentAssertions": [
        {
          "file": "pwa/src/app/features/settings/settings.page.ts",
          "mustContain": ["Ajustes", "Alertar pets", "Alertar pessoas"],
          "mustNotContain": ["Tema escuro", "Dark mode", "dark-mode-toggle"]
        },
        {
          "file": "pwa/public/manifest.webmanifest",
          "mustContain": ["Argos", "#f3f4f6", "standalone"]
        }
      ],
      "commands": [
        { "id": "e5-prod-build", "cwd": "pwa", "cmd": "npm run build -- --configuration=production" },
        { "id": "e5-test", "cwd": "pwa", "cmd": "npm test -- --watch=false" }
      ]
    }
  }
}
```

---

## Runner Determinístico (`evals/run-evals.mjs`)

```js
#!/usr/bin/env node
/**
 * Deterministic staged eval runner for Argos (MotoCam Studio) Angular PWA.
 * Usage:
 *   node evals/run-evals.mjs --stage E0
 *   node evals/run-evals.mjs --stage E1 --skip-commands
 *   node evals/run-evals.mjs --all
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const manifestPath = path.join(__dirname, 'evals.manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const args = process.argv.slice(2);
const skipCommands = args.includes('--skip-commands');
const runAll = args.includes('--all');
const stageIdx = args.indexOf('--stage');
const requestedStage = stageIdx !== -1 ? args[stageIdx + 1] : null;

const stagesToRun = runAll
  ? Object.keys(manifest.stages)
  : requestedStage
    ? [requestedStage]
    : null;

if (!stagesToRun || stagesToRun.some((s) => !manifest.stages[s])) {
  console.error(`Usage: node evals/run-evals.mjs --stage <${Object.keys(manifest.stages).join('|')}> [--skip-commands] | --all`);
  process.exit(2);
}

function readPkgDeps() {
  const pkgPath = path.join(repoRoot, manifest.targetDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

let totalChecks = 0;
let totalFailed = 0;

for (const stageId of stagesToRun) {
  const stage = manifest.stages[stageId];
  const results = [];
  const record = (name, ok, detail = '') => {
    totalChecks++;
    if (!ok) totalFailed++;
    results.push({ name, ok, detail });
  };

  // 1. Required files
  for (const rel of stage.requiredFiles || []) {
    const abs = path.join(repoRoot, rel);
    record(`file:${rel}`, fs.existsSync(abs), fs.existsSync(abs) ? '' : 'missing');
  }

  // 2. Package dependencies
  if (stage.requiredDeps || stage.forbiddenDeps) {
    const deps = readPkgDeps();
    if (!deps) {
      record('package.json:readable', false, 'pwa/package.json not found');
    } else {
      for (const d of stage.requiredDeps || []) {
        record(`dep:required:${d}`, Boolean(deps[d]), deps[d] ? deps[d] : 'not installed');
      }
      for (const d of stage.forbiddenDeps || []) {
        record(`dep:forbidden:${d}`, !deps[d], deps[d] ? `forbidden dep present (${deps[d]})` : 'absent');
      }
    }
  }

  // 3. Content assertions
  for (const assertion of stage.contentAssertions || []) {
    const abs = path.join(repoRoot, assertion.file);
    if (!fs.existsSync(abs)) {
      record(`content:${assertion.file}`, false, 'file missing');
      continue;
    }
    const text = fs.readFileSync(abs, 'utf8');
    for (const needle of assertion.mustContain || []) {
      record(`content:${assertion.file}:has(${needle})`, text.includes(needle), text.includes(needle) ? '' : 'missing expected token/string');
    }
    for (const forbidden of assertion.mustNotContain || []) {
      record(`content:${assertion.file}:no(${forbidden})`, !text.includes(forbidden), !text.includes(forbidden) ? '' : 'forbidden string found');
    }
  }

  // 4. Global forbidden regex across pwa/src
  if (stage.globalForbiddenRegex?.length) {
    const srcFiles = walkFiles(path.join(repoRoot, manifest.targetDir, 'src'));
    for (const pattern of stage.globalForbiddenRegex) {
      const re = new RegExp(pattern, 'i');
      const hits = srcFiles.filter((f) => re.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(repoRoot, f));
      record(`global:no(${pattern})`, hits.length === 0, hits.length ? `found in: ${hits.join(', ')}` : 'clean');
    }
  }

  // 5. Commands
  if (!skipCommands) {
    for (const c of stage.commands || []) {
      const cwd = path.join(repoRoot, c.cwd || '.');
      if (!fs.existsSync(cwd)) {
        record(`cmd:${c.id}`, false, `cwd missing: ${c.cwd}`);
        continue;
      }
      try {
        execSync(c.cmd, { cwd, stdio: 'pipe', encoding: 'utf8' });
        record(`cmd:${c.id}`, true, 'exit 0');
      } catch (err) {
        const stderr = (err.stderr || err.stdout || err.message || '').toString().trim().split('\n').slice(-4).join(' | ');
        record(`cmd:${c.id}`, false, stderr || 'non-zero exit');
      }
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`\n=== Stage ${stageId}: ${stage.name} (${passed}/${results.length} passed) ===`);
  for (const r of results) {
    const icon = r.ok ? 'PASS' : 'FAIL';
    console.log(`  [${icon}] ${r.name}${r.detail && !r.ok ? ` -> ${r.detail}` : ''}`);
  }
  if (failed === 0) {
    console.log(`  >>> STAGE ${stageId} GATE: PASSED`);
  } else {
    console.log(`  >>> STAGE ${stageId} GATE: FAILED (${failed} check(s))`);
  }
}

console.log(`\nSummary: ${totalChecks - totalFailed}/${totalChecks} checks passed.`);
process.exit(totalFailed === 0 ? 0 : 1);
```
