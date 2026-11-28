/**
 * One logical grid cell used to be 4 units. The whole 3D city is now scaled
 * up so a cell reads as an 8 m block; character models are scaled back down
 * so a citizen stays roughly 1.7 m tall. Vehicles and buildings grow with the
 * block, which fixes the toy-like proportions between people, cars and houses.
 */
export const WORLD_SCALE = 2;

/** Counter-scale for people, so they stay human sized inside the scaled city. */
export const CITIZEN_SCALE = 1 / WORLD_SCALE;

/** Vehicles grow with the block in plan, but not fully in height. */
export const VEHICLE_HEIGHT_SCALE = 0.72;

/** Lane centre offset in logical units (1.8 m in world space). */
export const LANE_OFFSET = 0.9;
