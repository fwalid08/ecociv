import type { WorldState } from '../game/types';
import { migrateWorld } from '../game/world/migrate';

export type SaveSlot = 'auto' | 'manual1' | 'manual2' | 'manual3';

export interface SaveMeta {
  slot: SaveSlot;
  label: string;
  savedAt: number;
  gameDay: number;
  population: number;
  cash: number;
  city: string;
}

const PREFIX = 'ecociv.save.';
const META_KEY = 'ecociv.saves.meta.v1';

const SLOT_LABEL: Record<SaveSlot, string> = {
  auto: 'Autosave',
  manual1: 'Slot 1',
  manual2: 'Slot 2',
  manual3: 'Slot 3',
};

function readMetaMap(): Partial<Record<SaveSlot, SaveMeta>> {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<SaveSlot, SaveMeta>>;
  } catch {
    return {};
  }
}

function writeMetaMap(map: Partial<Record<SaveSlot, SaveMeta>>): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable */
  }
}

export const SaveService = {
  save(world: WorldState, slot: SaveSlot = 'manual1'): SaveMeta | null {
    try {
      const payload = JSON.stringify(world);
      localStorage.setItem(PREFIX + slot, payload);
      const meta: SaveMeta = {
        slot,
        label: SLOT_LABEL[slot],
        savedAt: Date.now(),
        gameDay: Math.floor(world.time / 24) + 1,
        population: Object.values(world.cities).reduce((sum, c) => sum + c.population, 0),
        cash: world.player.cash,
        city: world.cities[world.activeCityId]?.name ?? '',
      };
      const map = readMetaMap();
      map[slot] = meta;
      writeMetaMap(map);
      return meta;
    } catch {
      return null;
    }
  },

  load(slot: SaveSlot): WorldState | null {
    try {
      const raw = localStorage.getItem(PREFIX + slot);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as WorldState;
      if (!parsed || !parsed.cities || !parsed.player) return null;
      // Saves from before rectangular footprints may have buildings sitting on roads.
      if (migrateWorld(parsed) > 0) SaveService.save(parsed, slot);
      return parsed;
    } catch {
      return null;
    }
  },

  list(): SaveMeta[] {
    const map = readMetaMap();
    return (Object.values(map) as SaveMeta[])
      .filter((m) => m && typeof m.savedAt === 'number')
      .sort((a, b) => b.savedAt - a.savedAt);
  },

  hasAny(): boolean {
    return this.list().length > 0 || Boolean(localStorage.getItem(PREFIX + 'auto'));
  },

  latest(): { slot: SaveSlot; meta: SaveMeta } | null {
    const list = this.list();
    if (list.length) return { slot: list[0].slot, meta: list[0] };
    return null;
  },

  remove(slot: SaveSlot): void {
    localStorage.removeItem(PREFIX + slot);
    const map = readMetaMap();
    delete map[slot];
    writeMetaMap(map);
  },
};
