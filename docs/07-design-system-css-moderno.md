# 07 — Design System com CSS Moderno Nativo e Design Engineering

Guia de estudo do kit `docs/design-mockups/` (`tokens.css`, `components.css`, `mockups.js`, `index.html`). Para ver: `python3 -m http.server 8090 --directory docs/design-mockups` e abra `http://127.0.0.1:8090/`.

## 1. Por que CSS nativo (zero Tailwind)?
- Os navegadores-alvo são só modernos (ADR-007), então `@layer`, `oklch()`, nesting, container queries, `<dialog>` e Popover são Baseline.
- Templates Angular ficam semânticos (`<mc-button variant="primary">`), sem dezenas de classes utilitárias.
- `tokens.css` + `components.css` migram 1:1 para `libs/design-system` (ADR-008).

## 2. Cascade Layers
```css
@layer tokens, base, components, utilities;
```
A ordem das camadas decide quem vence, **não** a especificidade. Dentro delas usamos `:where()` para zerar especificidade (ex.: reset de `box-sizing` e anel de foco). Nunca usamos `*` como reset global.

## 3. Cores: `oklch()` e `color-mix()`
- `oklch(L% C H)`: luminosidade perceptual uniforme → fácil calcular contraste.
- Derivações: `color-mix(in oklab, var(--c), transparent 80%)`. **Nunca `in oklch` com neutros/transparente**: no Chromium, croma baixo vira matiz 0° (tom avermelhado).
- Contraste WCAG AA: texto ≥ 4.5:1, bordas de controles ≥ 3:1. Por isso `#3B82F6` com texto branco (3.68:1) foi trocado por `oklch(54% 0.20 256)` (≥ 4.7:1).
- Estado nunca só por cor: pílulas usam formas diferentes (círculo, losango, quadrado, triângulo).

## 4. Top Layer nativa
- **`<dialog>` + `showModal()`**: foco preso, `Esc`, inert, `::backdrop` e retorno de foco de graça. Não usar `role="dialog"`/`aria-modal`.
- `closedby="any"` = clique fora fecha (Chrome/Firefox); Safari recebe fallback em JS.
- `overscroll-behavior: contain` no dialog e no `::backdrop` (com `overflow: hidden`) impede rolar a página atrás.
- Entrada/saída animadas: `@starting-style` + `transition-property: opacity, transform, display, overlay` + `transition-behavior: allow-discrete`. Nunca `display:flex` no `dialog` base — só em `dialog[open]`.
- Toasts: `popover="manual"` (sem `z-index`).

## 5. Layout responsivo
`container-type: inline-size` no app: o **componente** decide (≥ 920px = 2 colunas; abaixo = abas), por isso o "Simulador iPhone" se comporta igual a um celular real. `100dvh` evita o bug da barra do Safari.

## 6. Design Engineering (Emil Kowalski) aplicado

| Antes | Depois | Por quê |
| --- | --- | --- |
| `transition: all` | propriedades listadas | evita animar o que não deve |
| sem `:active` | `scale(0.97)` em 120ms | o botão "ouve" o toque |
| `scale(0)` na entrada | `scale(.96)` + opacidade | nada surge do nada |
| `ease-in` | `--ease-out` / `--ease-drawer` | resposta imediata |
| hover sempre ativo | `@media (hover:hover) and (pointer:fine)` | toque não dispara hover |
| keyframes em toasts | transitions + `@starting-style` | interrompíveis |
| salvar preset com clique | segurar 700ms com `clip-path` linear; soltar em 180ms | lento onde o usuário decide, rápido onde o sistema responde |
| fechar sheet por limiar fixo | distância ≥ 110px **ou** velocidade > 0,11 | um "flick" basta; arrasto para cima com atrito (×0,18) |

Movimento: tudo que é espacial fica em `prefers-reduced-motion: no-preference`; com `reduce` sobra só fade curto.

## 7. Verificação feita (harness)
Lighthouse: Acessibilidade 100, Boas práticas 100, SEO 100; zero erros de console; todos os botões do app ≥ 44×44px em 390×844; sem overflow horizontal. Checagens estáticas: zero `transition: all`, `scale(0)` e `color-mix(in oklch`.

## 8. Próxima fase
Importar `tokens.css`/`components.css` em `libs/design-system` (Angular 21 zoneless) e transformar cada bloco `.mc-*` em componente standalone com stories no Storybook.
