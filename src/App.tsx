import { useEffect, useState } from 'react';
import { loadDataset, type Dataset } from './lib/data';

export default function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDataset().then(setData, (e) => setError(String(e.message ?? e)));
  }, []);

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '64px 20px' }}>
      <h1 style={{ fontSize: 'clamp(2.5rem, 8vw, 4.5rem)', fontWeight: 800 }}>Vector Squeeze</h1>
      <p style={{ marginTop: 12, color: 'var(--ink-soft)' }}>
        Under construction. Screens arrive one at a time.
      </p>
      <p className="mono" style={{ marginTop: 24 }} role="status">
        {error ? `⚠️ ${error}` : data ? `✅ ${data.count} sentences × 384 numbers loaded` : 'Loading dataset…'}
      </p>
    </main>
  );
}
