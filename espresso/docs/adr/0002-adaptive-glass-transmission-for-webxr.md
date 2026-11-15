# 0002. Adaptive Glass Transmission for 60+ FPS WebXR

- **Status:** accepted

We chose an Adaptive Material Quality strategy that uses true `MeshPhysicalMaterial` `transmission` on capable Desktop sessions and automatically switches borosilicate glassware and crystal ice cubes to a single-pass physical Fresnel, clearcoat, and environment-reflection translucent material inside WebXR sessions (or if frame time degrades). In Three.js, `transmission > 0` triggers an extra full-scene render target pass per frame, which becomes prohibitively expensive in stereo VR rendering on mobile headsets when many glasses, ice cubes, and display cases are in view simultaneously.

## Consequences

- Desktop preserves true refractive `transmission` (`ior: 1.5` glass, `1.31` ice).
- WebXR maintains stereo 60+ FPS with convincing specular/Fresnel highlights from the `PMREMGenerator` cafe environment map.
