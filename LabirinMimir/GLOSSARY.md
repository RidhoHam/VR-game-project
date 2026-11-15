# LabirinMimir

First-person VR survival horror maze (formerly Backrooms Chimera VR) where the player navigates labyrinth corridors using only center-gaze interactions while evading or fending off the Chimera entity.

## Language

**Center Cursor**:
The single head-tracked reticle at the center of the player's view used for every interaction in Full VR.
_Avoid_: Mouse pointer, laser hand, dual-hand controller

**Gaze Dwell**:
Holding the Center Cursor steadily on an interactive target for a short duration to trigger selection without pressing a physical button.
_Avoid_: Gaze click, auto-tap, hover press

**Hybrid Gaze Navigation**:
The player movement system combining a look-down walk toggle with point-to-point Gaze Dwell movement toward Waypoints or open floor spots.
_Avoid_: Teleport-only, joystick locomotion

**Chimera**:
The hostile monster patrolling the maze that switches to pursuit when the player enters detection range.
_Avoid_: Enemy, ghost, bot

**Fuse**:
An objective collectible scattered in the maze that must all be gathered to power and unlock the Exit Gate.
_Avoid_: Key, crystal, coin

**Exit Gate**:
The escape portal in the maze that activates once all Fuses are collected and ends the session in a Win when reached.
_Avoid_: Finish line, goal door

**Mystery Drop**:
A randomly spawned item pickup in the maze that grants either a Blue Lantern, AK-47, or Panci.
_Avoid_: Loot box, crate, power-up

**Blue Lantern**:
A defensive light pickup thrown toward the Chimera to stun it and emit a temporary safe aura.
_Avoid_: Torch, flashbang

**Panci**:
A close-range melee pickup that automatically swings to knock back and stun the Chimera when aimed at within reach.
_Avoid_: Pan, bat, club

**AK-47**:
A limited-ammo ranged pickup that automatically fires bursts when the Center Cursor is aimed at the Chimera.
_Avoid_: Rifle, blaster, gun
