import { loadModel, useEmbedderStatus } from '../lib/embedder';

/** Download progress for the AI model, or a clear error with a retry button. */
export function ModelStatus() {
  const s = useEmbedderStatus();
  if (s.state === 'ready' || s.state === 'idle') return null;

  if (s.state === 'error') {
    return (
      <div className="status status-error" role="alert">
        <strong>😵 Model failed to load.</strong>
        <p>{s.message}</p>
        <button className="btn" onClick={loadModel}>Try again</button>
      </div>
    );
  }

  const pct = s.progress == null ? null : Math.round(s.progress * 100);
  return (
    <div className="status" role="status" aria-live="polite">
      <span>
        Downloading the AI model (about 23 MB, only the first time)…{pct != null && ` ${pct}%`}
      </span>
      <div className="progress" aria-hidden="true">
        <div className="progress-fill" style={{ transform: `scaleX(${(pct ?? 5) / 100})` }} />
      </div>
    </div>
  );
}
