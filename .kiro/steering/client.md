---
inclusion: fileMatch
fileMatchPattern: "packages/client/**"
---
# Rules for the client

- `main.ts` wires modules and runs the frame loop; put feature code in its own module and keep `main.ts` thin.
- Frame loop: no allocations in hot paths (reuse vectors and arrays), pool meshes (`bullets.ts`), throttle slow work.
- DOM: build with `el()` from `ui.ts`; never `innerHTML` with player text. Static HUD markup is in `index.html`.
- New buttons: `data-hint`, `aria-label` when the text is short, a `body.touch` position, the small-phone block
  (`@media (max-height: 380px)`), and the selector in `controls()` in `e2e/mobile.spec.ts`.
- Colours from the palette variables in `style.css`; nothing bright or neon.
- Sounds are synthesised in `sounds.ts`; scale by distance for other players.
- Controls and buttons must be explained in `help.ts` and `README.md`.
- Expose what tests need on `window.__vc` (end of `main.ts`).
