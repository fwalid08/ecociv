import { useEffect } from 'react';
import { useGameStore } from './store/gameStore';
import { GameScreen } from './components/GameScreen';
import { MainMenu } from './components/MainMenu/MainMenu';

export default function App() {
  const screen = useGameStore((s) => s.screen);

  useEffect(() => {
    document.body.dataset.state = screen === 'game' ? 'playing' : 'title';
  }, [screen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auto = params.get('autostart');
    if (auto && useGameStore.getState().screen === 'menu') {
      const gov = auto === 'gov' || auto === 'government';
      useGameStore.getState().newGame(
        gov ? 'Wali Kota' : 'Wira Adhitama',
        gov ? 'Pemerintah Kota' : 'Nordwind Holdings',
        { mode: gov ? 'government' : 'entrepreneur', tier: 'starter', cityId: 'greenfield' },
      );
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'game') return;
      const el = e.target as HTMLElement | null;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      const store = useGameStore.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        store.togglePause();
      } else if (e.key === '1') {
        store.setSpeed(1);
      } else if (e.key === '2') {
        store.setSpeed(2);
      } else if (e.key === '3') {
        store.setSpeed(4);
      } else if (e.key.toLowerCase() === 'm') {
        store.setShowMap(!store.showMap);
      } else if (e.key === 'Escape') {
        if (store.buildType) store.cancelBuild();
        else if (store.showMap) store.setShowMap(false);
        else if (store.showSaveLoad) store.setShowSaveLoad(false);
        else if (store.showSettings) store.setShowSettings(false);
        else if (store.selected) store.select(null);
        else if (store.panel) store.setPanel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  return screen === 'game' ? <GameScreen /> : <MainMenu />;
}
