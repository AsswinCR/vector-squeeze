import { useId } from 'react';
import { bytesPerVector, MODE_INFO, MODES, type Mode } from '../quant/memory';

/** Four big radio "tiles", one per storage mode. Arrow keys switch (native radios). */
export function ModeTabs({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const name = useId();
  return (
    <fieldset className="mode-tabs">
      <legend className="visually-hidden">Storage mode</legend>
      {MODES.map((m) => {
        const bytes = bytesPerVector(m);
        return (
          <label key={m} className={`mode-tab${m === mode ? ' on' : ''}`} style={{ '--mc': MODE_INFO[m].color } as React.CSSProperties}>
            <input type="radio" name={name} value={m} checked={m === mode} onChange={() => onChange(m)} />
            <span className="mode-name">{MODE_INFO[m].name}</span>
            <span className="mode-bytes mono">{bytes.toLocaleString()} bytes</span>
            <span className="jar" aria-hidden="true">
              <span className="jar-fill" style={{ transform: `scaleX(${bytes / 1536})` }} />
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
