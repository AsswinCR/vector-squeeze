import { useEffect, useMemo, useState } from 'react';
import { loadDataset, type Dataset } from './lib/data';
import { loadModel } from './lib/embedder';
import { TextToVector, type Current } from './screens/TextToVector';
import { SqueezeIt } from './screens/SqueezeIt';
import { SearchRace, type SpeedInfo } from './screens/SearchRace';
import { ScaleUp } from './screens/ScaleUp';
import { useIndex } from './lib/useIndex';
import { TurboContext } from './lib/turboContext';
import { DEFAULT_TURBO, type TurboSettings } from './quant/turbo';
import './App.css';

const STEPS = [
  { id: 'text', n: 1, label: 'Text → vector' },
  { id: 'squeeze', n: 2, label: 'Squeeze it' },
  { id: 'race', n: 3, label: 'Search race' },
  { id: 'scale', n: 4, label: 'Scale it up' },
];

export default function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const [turbo, setTurbo] = useState<TurboSettings>(DEFAULT_TURBO);
  const turboCtx = useMemo(() => ({ settings: turbo, setSettings: setTurbo }), [turbo]);
  const idx = useIndex(data, turbo);
  const [speed, setSpeed] = useState<SpeedInfo | null>(null);

  useEffect(() => {
    loadModel();
    loadDataset().then(setData, (e: Error) => setDataError(e.message));
  }, []);

  return (
    <TurboContext.Provider value={turboCtx}>
      <a className="skip" href="#text">Skip to the first screen</a>
      <header className="hero">
        <h1 className="logo" aria-label="Vector Squeeze">
          <span className="logo-a">Vector</span>
          <span className="logo-b">Squeeze</span>
        </h1>
        <p className="tagline">
          Every sentence an AI searches is a list of numbers. Let's see how small we can squeeze it,
          and what we lose.
        </p>
        <nav aria-label="Screens">
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>
                  <span className="step-n">{s.n}</span> {s.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <main>
        {dataError && (
          <div className="status status-error" role="alert">
            <strong>Couldn't load the sentence library.</strong> <p>{dataError}</p>
          </div>
        )}
        <TextToVector data={data} current={current} onChange={setCurrent} />
        <SqueezeIt current={current} idx={idx} />
        <SearchRace data={data} idx={idx} onSpeed={setSpeed} />
        <ScaleUp speed={speed} />
      </main>

      <footer className="foot">
        Made for learning. Everything runs in your browser, nothing is sent anywhere.{' '}
        <a href="https://github.com/AsswinCR/vector-squeeze">Source on GitHub</a>
      </footer>
    </TurboContext.Provider>
  );
}
