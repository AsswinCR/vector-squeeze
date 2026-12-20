import { createContext, useContext } from 'react';
import { DEFAULT_TURBO, type TurboSettings } from '../quant/turbo';

/** TurboQuant's bit setting is shared by every screen. */
export const TurboContext = createContext<{ settings: TurboSettings; setSettings: (s: TurboSettings) => void }>({
  settings: DEFAULT_TURBO,
  setSettings: () => {},
});

export const useTurbo = () => useContext(TurboContext);
