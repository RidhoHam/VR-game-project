# 0002: Unified Circle-vs-AABB Collision, Wall Occlusion, and BFS Corridor AI

Status: accepted

Previously, maze walls used inflated `Box3.intersectsSphere` boolean checks while monster AI forced movement through walls on failure and gaze raycasts pierced through walls. We replaced this with an iterative 2D Circle-vs-AABB push-out resolver shared by player and Chimera, wall occlusion on all Center Cursor raycasts, and a baked 1.5m-cell 2D grid BFS pathfinder so Chimera navigates corridors cleanly without tunneling or snagging.
