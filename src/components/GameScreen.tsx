import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import { runtime } from '../game/runtime';
import { WorldRenderer } from '../game/rendering/WorldRenderer';
import { TopBar } from './HUD/TopBar';
import { BottomBar } from './HUD/BottomBar';
import { LeftRail } from './HUD/LeftRail';
import { SidePanel } from './panels/SidePanel';
import { Inspector } from './Inspector/Inspector';
import { Toasts } from './overlays/Toasts';
import { WorldMap } from './overlays/WorldMap';
import { SaveLoadModal } from './overlays/SaveLoadModal';
import { SettingsModal } from './overlays/SettingsModal';

export function GameScreen() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const showMap = useGameStore((s) => s.showMap);
  const showSaveLoad = useGameStore((s) => s.showSaveLoad);
  const showSettings = useGameStore((s) => s.showSettings);
  const cityFlash = useGameStore((s) => s.cityFlash);

  useEffect(() => {
    const host = canvasRef.current;
    const world = runtime.world;
    if (!host || !world) return;
    const renderer = new WorldRenderer(host, world, {
      onPick: (pick) => {
        const store = useGameStore.getState();
        if (!pick) {
          store.select(null);
          return;
        }
        store.select({ kind: pick.kind as 'building' | 'citizen' | 'vehicle', id: pick.id });
      },
      onGroundClick: (cell) => {
        const store = useGameStore.getState();
        if (store.buildType) {
          store.buildAt(cell.gx, cell.gz);
        } else {
          store.select(null);
        }
      },
      onCancelBuild: () => useGameStore.getState().cancelBuild(),
    });
    runtime.setRenderer(renderer);
    runtime.pushSnapshot();
    return () => {
      runtime.setRenderer(null);
      renderer.dispose();
    };
  }, []);

  return (
    <div className="game-screen">
      <div className="world-canvas" ref={canvasRef} />
      <TopBar />
      <LeftRail />
      <SidePanel />
      <Inspector />
      <BottomBar />
      <Toasts />
      {showMap && <WorldMap />}
      {showSaveLoad && <SaveLoadModal />}
      {showSettings && <SettingsModal />}
      {cityFlash && (
        <div className="city-flash">
          <div className="city-flash-inner">
            <span className="city-flash-kicker">Memasuki kota</span>
            <span className="city-flash-name">{cityFlash}</span>
          </div>
        </div>
      )}
    </div>
  );
}
