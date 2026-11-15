# 0004. Unified Layered Liquid Shader and Dynamic Foam Canvas

- **Status:** accepted

Rather than spawning separate geometry meshes per fluid layer or running an expensive grid fluid simulation, every beverage vessel shares a unified multi-layer GLSL `ShaderMaterial` for its interior liquid volume (handling `-86°C` cascade tendrils, 3-band color strata, tonic carbonation, steam vortex swirl, and interior ganache cross-hatch) paired with a `512x512` `Foam Canvas` (`CanvasTexture`) cap for cocoa stencils and freehand etching, plus spring-damper physics driving a vertex-wobble shader for whole caramel flan puddings.

## Consequences

- All five 2026 signature drinks and arbitrary Free-Play combinations render in minimal draw calls at 60+ FPS in WebXR.
- Freehand latte art etching draws smoothly onto UV-mapped cup foam without creating hundreds of stroke decal meshes.
