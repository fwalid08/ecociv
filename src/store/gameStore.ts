import { create } from 'zustand';
import type { BuildingType, CityId, Company, ProductId } from '../game/types';
import type { GameSnapshot } from '../game/snapshot';
import { runtime } from '../game/runtime';
import { SaveService, type SaveMeta, type SaveSlot } from '../services/SaveService';
import {
  applyFoodSubsidy, applyInfrastructure, buildBuilding, changeTax, createPlayerCompany,
  createPlayerShipment, injectCapital, repayPlayerLoan, setActiveCompany, setCompanyPricing,
  setCompanyProduction, takePlayerLoan, withdrawDividend,
} from '../game/actions';

export type PanelId =
  | 'overview' | 'population' | 'economy' | 'businesses' | 'construction'
  | 'market' | 'trade' | 'finance' | 'government';

export interface SelectedObject {
  kind: 'building' | 'citizen' | 'vehicle' | 'city';
  id: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad';
}

interface GameStore {
  screen: 'menu' | 'game';
  snap: GameSnapshot | null;
  menuScreen: 'main' | 'load' | 'settings' | 'newgame';
  panel: PanelId | null;
  selected: SelectedObject | null;
  buildType: BuildingType | null;
  showMap: boolean;
  showSettings: boolean;
  showSaveLoad: boolean;
  saves: SaveMeta[];
  toast: ToastMessage | null;
  cameraMode: 'city' | 'map';
  muted: boolean;
  cityFlash: string | null;

  setScreen: (s: 'menu' | 'game') => void;
  setMenuScreen: (s: GameStore['menuScreen']) => void;
  setPanel: (p: PanelId | null) => void;
  select: (sel: SelectedObject | null) => void;
  setBuildType: (t: BuildingType | null) => void;
  setShowMap: (v: boolean) => void;
  setShowSettings: (v: boolean) => void;
  setShowSaveLoad: (v: boolean) => void;
  showToast: (text: string, kind?: ToastMessage['kind']) => void;
  refreshSaves: () => void;
  flashCity: (name: string) => void;

  newGame: (playerName: string, companyName: string) => void;
  continueGame: () => void;
  loadSlot: (slot: SaveSlot) => void;
  saveSlot: (slot: SaveSlot) => void;
  quitToMenu: () => void;

  setCity: (cityId: CityId) => void;
  setSpeed: (s: number) => void;
  togglePause: () => void;

  buildAt: (gx: number, gz: number) => void;
  cancelBuild: () => void;

  makeCompany: (name: string, sector: Company['sector']) => void;
  switchCompany: (id: string) => void;
  updatePricing: (id: string, v: number) => void;
  updateProduction: (id: string, v: number) => void;
  withdraw: (id: string) => void;
  inject: (id: string, amount: number) => void;

  ship: (from: CityId, to: CityId, product: ProductId, qty: number) => void;
  borrow: (amount: number) => void;
  repay: (loanId: string) => void;
  tax: (kind: 'residential' | 'business', value: number) => void;
  subsidize: () => void;
  infrastructure: () => void;

  setShadows: (v: boolean) => void;
  setQuality: (q: 'high' | 'medium' | 'low') => void;
  setCameraSpeed: (v: number) => void;
}

let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function message(text: string, kind: ToastMessage['kind'] = 'info') {
  return { id: ++toastId, text, kind };
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'menu',
  snap: null,
  menuScreen: 'main',
  panel: 'overview',
  selected: null,
  buildType: null,
  showMap: false,
  showSettings: false,
  showSaveLoad: false,
  saves: SaveService.list(),
  toast: null,
  cameraMode: 'city',
  muted: false,
  cityFlash: null,

  setScreen: (s) => set({ screen: s }),
  setMenuScreen: (s) => set({ menuScreen: s }),
  setPanel: (p) => set({ panel: p }),
  select: (sel) => {
    set({ selected: sel });
    runtime.setSelected(sel?.kind ?? null, sel?.id ?? null);
    if (sel) runtime.focusOn(sel.kind === 'building' || sel.kind === 'citizen' ? sel.kind : null, sel.id);
  },
  setBuildType: (t) => {
    set({ buildType: t, selected: null, panel: t ? 'construction' : get().panel });
    runtime.setBuildMode(t);
    runtime.setSelected(null, null);
  },
  setShowMap: (v) => set({ showMap: v }),
  setShowSettings: (v) => set({ showSettings: v }),
  setShowSaveLoad: (v) => {
    set({ showSaveLoad: v, saves: SaveService.list() });
  },
  refreshSaves: () => set({ saves: SaveService.list() }),
  flashCity: (name) => {
    set({ cityFlash: name });
    setTimeout(() => set({ cityFlash: null }), 1200);
  },
  showToast: (text, kind = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: message(text, kind) });
    toastTimer = setTimeout(() => set({ toast: null }), 3600);
  },

  newGame: (playerName, companyName) => {
    runtime.startNewGame(playerName || 'Pemain', companyName || 'Nordwind Holdings');
    set({ screen: 'game', panel: 'overview', selected: null, buildType: null, showMap: false });
    get().showToast('Dunia baru dimulai. Selamat datang di lembah ECOCIV.', 'good');
    get().refreshSaves();
  },

  continueGame: () => {
    const latest = SaveService.latest();
    const slot = latest?.slot ?? 'auto';
    const world = SaveService.load(slot);
    if (!world) {
      get().showToast('Tidak ada simpanan yang bisa dimuat.', 'bad');
      return;
    }
    runtime.loadWorld(world);
    set({ screen: 'game', panel: 'overview', selected: null, buildType: null });
    get().showToast('Permainan dilanjutkan.', 'good');
  },

  loadSlot: (slot) => {
    const world = SaveService.load(slot);
    if (!world) {
      get().showToast('Slot simpanan kosong.', 'bad');
      return;
    }
    runtime.loadWorld(world);
    set({ screen: 'game', menuScreen: 'main', showSaveLoad: false, selected: null, buildType: null });
    get().showToast('Permainan dimuat.', 'good');
  },

  saveSlot: (slot) => {
    const meta = runtime.save(slot);
    get().refreshSaves();
    if (meta) get().showToast(`Tersimpan di ${slot === 'auto' ? 'autosave' : slot.replace('manual', 'Slot ')}.`, 'good');
    else get().showToast('Gagal menyimpan (penyimpanan browser penuh?).', 'bad');
  },

  quitToMenu: () => {
    runtime.setPaused(true);
    set({ screen: 'menu', menuScreen: 'main', snap: get().snap, selected: null, buildType: null });
    runtime.setBuildMode(null);
  },

  setCity: (cityId) => {
    const city = get().snap?.cities.find((c) => c.id === cityId);
    runtime.setCity(cityId);
    set({ selected: null, buildType: null, showMap: false });
    runtime.setBuildMode(null);
    if (city) get().flashCity(city.name);
  },

  setSpeed: (s) => {
    runtime.setSpeed(s);
  },

  togglePause: () => {
    runtime.togglePause();
  },

  buildAt: (gx, gz) => {
    const world = runtime.world;
    const type = get().buildType;
    if (!world || !type) return;
    const res = buildBuilding(world, type, gx, gz);
    if (!res.ok) {
      get().showToast(res.error ?? 'Tidak bisa membangun di sini', 'bad');
      return;
    }
    get().showToast(res.message ?? 'Pembangunan dimulai', 'good');
    runtime.pushSnapshot();
    runtime.focusOn(null, null);
  },

  cancelBuild: () => {
    set({ buildType: null });
    runtime.setBuildMode(null);
  },

  makeCompany: (name, sector) => {
    const world = runtime.world;
    if (!world) return;
    const res = createPlayerCompany(world, name, sector);
    if (!res.ok) {
      get().showToast(res.error ?? 'Gagal mendirikan perusahaan', 'bad');
      return;
    }
    get().showToast(res.message ?? 'Perusahaan didirikan', 'good');
    runtime.pushSnapshot();
  },

  switchCompany: (id) => {
    const world = runtime.world;
    if (!world) return;
    setActiveCompany(world, id);
    get().showToast('Perusahaan aktif diganti.', 'info');
    runtime.pushSnapshot();
  },

  updatePricing: (id, v) => {
    const world = runtime.world;
    if (!world) return;
    setCompanyPricing(world, id, v);
    runtime.pushSnapshot();
  },

  updateProduction: (id, v) => {
    const world = runtime.world;
    if (!world) return;
    setCompanyProduction(world, id, v);
    runtime.pushSnapshot();
  },

  withdraw: (id) => {
    const world = runtime.world;
    if (!world) return;
    const res = withdrawDividend(world, id);
    get().showToast(res.ok ? res.message ?? 'Kas ditarik' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  inject: (id, amount) => {
    const world = runtime.world;
    if (!world) return;
    const res = injectCapital(world, id, amount);
    get().showToast(res.ok ? res.message ?? 'Modal masuk' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  ship: (from, to, product, qty) => {
    const world = runtime.world;
    if (!world) return;
    const res = createPlayerShipment(world, from, to, product, qty);
    get().showToast(res.ok ? res.message ?? 'Pengiriman berangkat' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  borrow: (amount) => {
    const world = runtime.world;
    if (!world) return;
    const res = takePlayerLoan(world, amount);
    get().showToast(res.ok ? res.message ?? 'Pinjaman cair' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  repay: (loanId) => {
    const world = runtime.world;
    if (!world) return;
    const res = repayPlayerLoan(world, loanId);
    get().showToast(res.ok ? res.message ?? 'Lunas' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  tax: (kind, value) => {
    const world = runtime.world;
    if (!world) return;
    changeTax(world, kind, value);
    runtime.pushSnapshot();
  },

  subsidize: () => {
    const world = runtime.world;
    if (!world) return;
    const res = applyFoodSubsidy(world);
    get().showToast(res.ok ? res.message ?? 'Subsidi disalurkan' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  infrastructure: () => {
    const world = runtime.world;
    if (!world) return;
    const res = applyInfrastructure(world);
    get().showToast(res.ok ? res.message ?? 'Perbaikan selesai' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  setShadows: (v) => {
    const world = runtime.world;
    if (world) world.settings.shadows = v;
    runtime.applySettings();
    runtime.pushSnapshot();
  },

  setQuality: (q) => {
    const world = runtime.world;
    if (world) world.settings.quality = q;
    runtime.applySettings();
    runtime.pushSnapshot();
  },

  setCameraSpeed: (v) => {
    const world = runtime.world;
    if (world) world.settings.cameraSpeed = v;
    runtime.applySettings();
    runtime.pushSnapshot();
  },
}));

runtime.sink = (snap) => useGameStore.setState({ snap });

if (typeof window !== 'undefined') {
  (window as unknown as { __ecociv: unknown }).__ecociv = { store: useGameStore, runtime };
}
