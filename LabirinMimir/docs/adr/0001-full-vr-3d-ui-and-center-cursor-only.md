# 0001: Full VR 3D Spatial UI and Center-Cursor-Only Interaction

Status: accepted

Browser WebXR (`immersive-vr`) sessions do not render standard HTML DOM overlays unless `dom-overlay` is supported, and target headsets like Cardboard/Shinecon may have no hand controllers. We require one initial HTML user gesture (`MASUK FULL VR`) to satisfy browser WebXR/Fullscreen security policies, and render all Lobby, Settings, Status HUD, Hybrid Gaze Navigation controls, and Win/Lose screens as Three.js 3D world/camera-attached panels operated exclusively via Center Cursor Gaze Dwell, with an automatic Stereo Split-Screen fallback when WebXR is unavailable.
