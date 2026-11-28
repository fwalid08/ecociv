import { create } from 'zustand';
import type { BuildingType, CityId, CityPolicies, Company, ComplaintKind, ProductId } from '../game/types';
import type { NewGameOptions } from '../game/data/initialWorld';
import type { GameSnapshot } from '../game/snapshot';
import { runtime } from '../game/runtime';
import { SaveService, type SaveMeta, type SaveSlot } from '../services/SaveService';
import {
  acceptPublicTender, accommodateComplaintAction, applyFoodSubsidy, applyForJob,
  applyInfrastructure, buildBuilding, buyPersonalCar, buyPersonalHome, changeTax, createPlayerCompany,
  createPlayerShipment, decidePermitAction, filePlayerComplaint, fundHousing, injectCapital,
  openHousingTenderAction, quitJob, repayPlayerLoan, respondToComplaints, sellPersonalProperty,
  setActiveCompany, setCompanyPricing, setCompanyProduction, takePlayerLoan,
  toggleRestrictedZoneAction, updateCityPolicyAction, withdrawDividend,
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

  newGame: (playerName: string, companyName: string, opts?: NewGameOptions) => void;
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

  applyJob: (buildingId: string) => void;
  leaveJob: () => void;
  claimTender: (contractId: string) => void;
  submitComplaint: (kind: ComplaintKind, text: string) => void;
  buyHome: (listingId: string) => void;
  buyCar: () => void;
  sellProperty: (buildingId: string) => void;

  ship: (from: CityId, to: CityId, product: ProductId, qty: number) => void;
  borrow: (amount: number) => void;
  repay: (loanId: string) => void;
  tax: (kind: 'residential' | 'business', value: number) => void;
  subsidize: () => void;
  infrastructure: () => void;
  handleComplaint: (complaintId: string) => void;
  handleAllComplaints: () => void;
  openSocialHousingTender: () => void;
  createHousingTenderFor: (householdId: string) => void;
  updatePolicy: (patch: Partial<CityPolicies>) => void;
  toggleRestrictedZone: (zoneId: string) => void;
  decidePermit: (permitId: string, decision: 'approve' | 'reject') => void;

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
  setPanel: (p) => {
    if (p === 'government' && get().snap?.player.mode !== 'government') return;
    set({ panel: p });
  },
  select: (sel) => {
    set({ selected: sel });
    runtime.setSelected(sel?.kind ?? null, sel?.id ?? null);
    if (sel) {
      const k = sel.kind === 'building' || sel.kind === 'citizen' || sel.kind === 'vehicle' ? sel.kind : null;
      runtime.focusOn(k, sel.id);
    }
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

  newGame: (playerName, companyName, opts) => {
    runtime.startNewGame(playerName || 'Pemain', companyName || 'Nordwind Holdings', opts);
    set({ screen: 'game', panel: 'overview', selected: null, buildType: null, showMap: false });
    const msg =
      opts?.mode === 'government'
        ? 'Anda menjabat sebagai Wali Kota. Kelola pajak, layanan, dan keluhan warga.'
        : opts?.tier === 'zero'
          ? 'Mulai dari nol! Lamar pekerjaan dulu di kota lalu dirikan perusahaan.'
          : 'Dunia baru dimulai. Selamat datang di lembah ECOCIV.';
    get().showToast(msg, 'good');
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

  applyJob: (buildingId) => {
    const world = runtime.world;
    if (!world) return;
    const res = applyForJob(world, buildingId);
    get().showToast(res.ok ? res.message ?? 'Diterima bekerja' : res.error ?? 'Gagal melamar', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  leaveJob: () => {
    const world = runtime.world;
    if (!world) return;
    const res = quitJob(world);
    get().showToast(res.ok ? res.message ?? 'Berhenti kerja' : res.error ?? 'Gagal', res.ok ? 'info' : 'bad');
    runtime.pushSnapshot();
  },

  claimTender: (contractId) => {
    const world = runtime.world;
    if (!world) return;
    const res = acceptPublicTender(world, contractId);
    get().showToast(res.ok ? res.message ?? 'Tender diambil' : res.error ?? 'Gagal mengambil tender', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  submitComplaint: (kind, text) => {
    const world = runtime.world;
    if (!world) return;
    const res = filePlayerComplaint(world, kind, text);
    get().showToast(res.ok ? res.message ?? 'Laporan terkirim' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  buyHome: (listingId) => {
    const world = runtime.world;
    if (!world) return;
    const res = buyPersonalHome(world, listingId);
    get().showToast(res.ok ? res.message ?? 'Properti dibeli' : res.error ?? 'Gagal membeli rumah', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  buyCar: () => {
    const world = runtime.world;
    if (!world) return;
    const res = buyPersonalCar(world);
    get().showToast(res.ok ? res.message ?? 'Mobil dibeli' : res.error ?? 'Gagal membeli mobil', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  sellProperty: (buildingId) => {
    const world = runtime.world;
    if (!world) return;
    const res = sellPersonalProperty(world, buildingId);
    get().showToast(res.ok ? res.message ?? 'Properti ditawarkan' : res.error ?? 'Gagal menawarkan properti', res.ok ? 'good' : 'bad');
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

  handleComplaint: (complaintId) => {
    const world = runtime.world;
    if (!world) return;
    const res = accommodateComplaintAction(world, complaintId);
    get().showToast(res.ok ? res.message ?? 'Keluhan ditangani' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  handleAllComplaints: () => {
    const world = runtime.world;
    if (!world) return;
    const res = respondToComplaints(world);
    get().showToast(res.ok ? res.message ?? 'Keluhan ditangani' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  openSocialHousingTender: () => {
    const world = runtime.world;
    if (!world) return;
    const res = fundHousing(world);
    get().showToast(res.ok ? res.message ?? 'Tender rumah dibuka' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  createHousingTenderFor: (householdId) => {
    const world = runtime.world;
    if (!world) return;
    const res = openHousingTenderAction(world, householdId);
    get().showToast(res.ok ? res.message ?? 'Tender rumah dibuka' : res.error ?? 'Gagal', res.ok ? 'good' : 'bad');
    runtime.pushSnapshot();
  },

  updatePolicy: (patch) => {
    const world = runtime.world;
    if (!world) return;
    const res = updateCityPolicyAction(world, patch);
    get().showToast(res.message ?? 'Kebijakan kota diperbarui', 'info');
    runtime.pushSnapshot();
  },

  toggleRestrictedZone: (zoneId) => {
    const world = runtime.world;
    if (!world) return;
    const res = toggleRestrictedZoneAction(world, zoneId);
    get().showToast(res.message ?? 'Zonasi wilayah diperbarui', 'info');
    runtime.pushSnapshot();
  },

  decidePermit: (permitId, decision) => {
    const world = runtime.world;
    if (!world) return;
    const res = decidePermitAction(world, permitId, decision);
    get().showToast(
      res.ok ? res.message ?? (decision === 'approve' ? 'Izin disetujui' : 'Izin ditolak') : res.error ?? 'Gagal memproses izin',
      res.ok ? (decision === 'approve' ? 'good' : 'info') : 'bad',
    );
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
