# 0001. Modular Vite ES Architecture Over Single-File HTML

- **Status:** accepted

We chose a modular Vite ES module structure under `src/` (while keeping `three` and Three.js addons cleanly bundled/resolved via Vite) instead of collapsing the entire application into a single standalone `index.html` with CDN importmaps. Although the initial prompt suggested a single HTML file, building procedural PBR texture generators, custom GLSL fluid/foam shaders, Web Audio ASMR synthesis, a full 360-degree cafe interior, and a multi-drink recipe state machine inside one file would create severe coupling and hinder iteration, while Vite already provides the HTTPS/ngrok workflow required for testing on WebXR headsets.

## Consequences

- Code stays organized by domain (`WorldBuilder`, `IngredientsSystem`, `EquipmentManager`, `FluidAndFoamShaders`, `SingleReticleController`, `RecipeOrderSystem`, `AudioEngine`, `TexturesPBR`).
- Running or building the app uses `bun run dev` / `bun run build` rather than opening `index.html` directly from `file://`.
