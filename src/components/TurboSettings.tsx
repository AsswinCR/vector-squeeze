import { useId } from 'react';
import { useTurbo } from '../lib/turboContext';
import { bytesPerVector } from '../quant/memory';
import type { TurboSettings as Settings } from '../quant/turbo';

const BITS: Settings['bits'][] = [1, 2, 3, 4];

/** Bit budget (1–4 bits per number) and the optional QJL correction. */
export function TurboSettings({ compact = false }: { compact?: boolean }) {
  const { settings, setSettings } = useTurbo();
  const name = useId();
  return (
    <div className={`turbo-settings${compact ? ' compact' : ''}`}>
      <fieldset className="seg">
        <legend>TurboQuant bits per number</legend>
        {BITS.map((b) => (
          <label key={b} className={settings.bits === b ? 'on' : ''}>
            <input type="radio" name={name} checked={settings.bits === b} onChange={() => setSettings({ ...settings, bits: b })} />
            {b}
          </label>
        ))}
      </fieldset>
      <label className="qjl-toggle">
        <input type="checkbox" checked={settings.qjl} onChange={(e) => setSettings({ ...settings, qjl: e.target.checked })} />
        QJL error fix <span className="hint">(1 of the bits + 4 bytes)</span>
      </label>
      <span className="mono turbo-bytes">= {bytesPerVector('turbo', settings)} bytes/vector</span>
    </div>
  );
}
