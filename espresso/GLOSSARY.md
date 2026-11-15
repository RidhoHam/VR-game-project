# 2026 Barista Simulator

A first-person 3D and WebXR specialty coffee simulator centered on tactile single-reticle craft, procedural PBR/shader materials, and diegetic 2026 signature beverages.

## Language

### Interaction & Navigation

**Single Center Reticle**:
The sole viewport-centered gaze/aim cursor shared across WebXR, Desktop, and Mobile for contextual inspection, `OnTap`, `OnHold`, and `Gaze-Dwell`.
_Avoid_: Multi-ray, Dual-hand pointer, Crosshair array

**Station Hotspot**:
A fixed ergonomic anchor point along the espresso bar that the player glides to via `OnTap` to focus on a specific work zone.
_Avoid_: Waypoint, Teleport pad

**POV Socket**:
The barista's single right-hand camera-attached anchor that carries one held tool, portafilter, or vessel at a time with subtle motion sway.
_Avoid_: Inventory slot, Dual hands

**Home Socket**:
The resting countertop, rack, or mat position to which an unused tool or bottle automatically returns during a Smart Tool Swap.
_Avoid_: Spawn point, Dock

**Work Socket**:
An explicit interactive placement target (such as a group head, scale, tamping mat, drip tray, or serving slot) where a held vessel or portafilter must be placed via `OnTap`.
_Avoid_: Snap zone, Drop target

**Smart Tool Swap**:
Auto-returning a held tool or squeeze bottle to its Home Socket when tapping another tool, contrasted with explicit Work Socket placement required for drink vessels and portafilters.
_Avoid_: Auto-drop, Inventory switch

**Auto-Hold Lock**:
A continuous `OnHold` state engaged automatically after `0.85s` of Gaze-Dwell that persists until the player looks off the target or the action reaches its safe limit.
_Avoid_: Toggle macro, Sticky click

**Cup-Focus Soft Lock**:
Temporary camera zoom and rotational dampening onto the cup rim engaged during freehand foam etching `OnHold` so aim movement steers the etching pen cleanly.
_Avoid_: Camera freeze, Drawing modal

### Bar Operations & Game Loop

**Showcase Career**:
The cozy, untimed five-ticket progression where each 2026 signature drink is crafted step-by-step with quality feedback and no shift-timer failure.
_Avoid_: Timed shift, Rush mode

**Free-Play Sandbox**:
Unrestricted bar mode granting immediate access to every vessel, tool, and raw ingredient—including bonus variants outside the five Showcase Career tickets.
_Avoid_: Practice mode, Creative mode

**Order Ticket**:
A diegetic recipe card clipped to the wooden rail specifying a drink's ingredients, preparation steps, and presentation criteria.
_Avoid_: Quest, Task card

**Oak Serving Tray**:
The five-slot wooden presentation tray on the serving pass where finished beverages accumulate before triggering the Brass Service Bell showcase orbit.
_Avoid_: Counter dropoff, Finish zone

**POS Tablet**:
The diegetic touchscreen terminal on the serving pass for switching between Showcase Career and Free-Play Sandbox, choosing bonus tickets, and clearing the Oak Serving Tray.
_Avoid_: Pause menu, Settings modal

**Pitcher Rinser**:
The recessed countertop star-spray basin used both to wash milk pitchers and to empty and reset any mis-crafted beverage vessel without soft-locking.
_Avoid_: Trash bin, Sink reset

**Brass Service Bell**:
The countertop bell on the serving pass whose `OnTap` launches a cinematic camera orbit around all finished drinks on the Oak Serving Tray.
_Avoid_: Submit button, Finish trigger

### Materials, Shaders & Beverages

**Adaptive Material Quality**:
Runtime selection between full `MeshPhysicalMaterial` transmission on Desktop and a lightweight single-pass Fresnel/specular translucent glass material in WebXR or low-FPS conditions.
_Avoid_: Low-poly mode, Quality downgrade

**Foam Canvas**:
The dynamic `512x512` `CanvasTexture` capping a beverage that accepts real-time freehand etching strokes and cocoa stencil dustings.
_Avoid_: Latte overlay, Decal plane
