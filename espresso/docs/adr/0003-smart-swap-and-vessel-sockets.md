# 0003. Smart Tool Swap vs Explicit Vessel Placement

- **Status:** accepted

With a single `POV Socket` driven by one center reticle, tapping a new tool or ingredient bottle while already holding a tool automatically returns the previous tool to its `Home Socket` (`Smart Tool Swap`). However, when the player is holding a drink vessel (glass, ceramic cup) or loaded portafilter, tapping another object will not auto-swap or discard it—the player must explicitly place the vessel onto a highlighted `Work Socket` via `OnTap`.

## Consequences

- Multi-tool workflows (funnel -> WDT -> tamper -> squeeze bottle -> etching pen) stay fast with zero backtracking to put tools away.
- In-progress drinks and dosed coffee pucks are protected from accidental deletion when aiming slightly off a target.
