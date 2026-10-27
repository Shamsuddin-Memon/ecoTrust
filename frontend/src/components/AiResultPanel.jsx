import { useState } from 'react';
import MapView from './MapView';

const STATUS_TEXT = {
  approved: 'Verified and auto-approved by the admin rule - the AI count agrees with the reported count.',
  pending: 'AI count agrees with the reported count (within tolerance). The record is now queued for admin approval.',
  mismatch: 'The reported count deviates too much from the AI count. Re-upload corrected evidence or a full-site image.',
  rejected: 'No plantation detected in this image. The submission was rejected automatically and administrators were alerted.',
};

function pct(v) { return v == null ? '—' : `${Math.round(v * 100)}%`; }

/**
 * Explainable AI verification result (Fig 5.9): decision, metrics, annotated
 * detection image, crown-density heatmap, spatial distribution grid and GPS map.
 */
export default function AiResultPanel({ plantation: p, compact = false, showMap = true, children }) {
  const [view, setView] = useState(p.annotatedImageUrl ? 'annotated' : 'original');
  const d = p.aiDetails || {};
  const grid = d.gridCounts;
  const gridMax = grid ? Math.max(1, ...grid.flat()) : 1;
  const deviation = p.deviationPercent;
  const devClass = deviation == null ? '' : deviation <= 10 ? '' : deviation <= 25 ? 'amber' : 'red';
  const images = [
    p.annotatedImageUrl && { key: 'annotated', label: '🟩 AI detections', url: p.annotatedImageUrl },
    p.heatmapImageUrl && { key: 'heatmap', label: '🔥 Density heatmap', url: p.heatmapImageUrl },
    { key: 'original', label: '🖼️ Original', url: p.imageUrl },
  ].filter(Boolean);
  const current = images.find((i) => i.key === view) || images[images.length - 1];

  return (
    <div className="card mb1" data-testid="ai-result" style={{ borderColor: p.aiVerified ? 'var(--green-500)' : 'var(--line)' }}>
      <div className="flex between wrap">
        <h3 style={{ margin: 0 }}>🤖 AI Verification Result</h3>
        <div className="flex">
          {p.aiEngine && <span className="badge neutral">{p.aiEngine} engine{p.aiProcessingMs != null ? ` · ${p.aiProcessingMs} ms` : ''}</span>}
          <span className={`badge ${p.verificationStatus}`}>{p.verificationStatus}</span>
        </div>
      </div>

      <div className="grid cols-4 mt1 tight">
        <div className="stat-card"><div className="label">Reported</div><div className="value">{p.treeCount}</div><div className="extra">by the NGO</div></div>
        <div className="stat-card"><div className="label">AI Detected 🌳</div><div className="value">{p.aiTreeCount ?? '—'}</div>
          <div className="extra">{d.rawCount != null && d.rawCount !== p.aiTreeCount ? `${d.rawCount} crowns × calibration` : 'tree crowns counted'}</div></div>
        <div className={`stat-card ${devClass === 'red' ? 'danger' : devClass === 'amber' ? 'warn' : ''}`}>
          <div className="label">Deviation</div><div className="value">{deviation != null ? `${deviation}%` : '—'}</div>
          <div className="extra">tolerance applies</div></div>
        <div className="stat-card"><div className="label">Confidence</div><div className="value">{pct(p.confidenceScore)}</div>
          <div className="meter" style={{ marginTop: 4 }}><div style={{ width: pct(p.confidenceScore) }} /></div></div>
      </div>

      <div className={`decision ${p.verificationStatus} mt1`}>
        <b>Decision:</b> {STATUS_TEXT[p.verificationStatus]}<br />
        <span className="small">{p.aiMessage}</span>
      </div>

      <div className="grid cols-2 mt1">
        <div>
          {images.length > 1 && (
            <div className="tabs sub">
              {images.map((i) => <button key={i.key} className={current.key === i.key ? 'active' : ''} onClick={() => setView(i.key)}>{i.label}</button>)}
            </div>
          )}
          <img src={current.url} alt="AI detection overlay" className="evidence-img" />
          {current.key === 'heatmap' && <div className="hint">Red = densely planted areas, blue = sparse areas or gaps. Useful for spotting unplanted zones.</div>}
        </div>
        <div>
          <div className="grid cols-2 tight">
            <div className="card" style={{ padding: '.9rem' }}>
              <div className="small muted">Vegetation coverage</div>
              <b style={{ fontSize: '1.2rem' }}>{pct(p.vegetationCoverage)}</b>
              <div className="meter" style={{ marginTop: 4 }}><div style={{ width: pct(p.vegetationCoverage) }} /></div>
              {d.relevance && <div className="tiny muted mt1">{Math.round(d.relevance.treeTileFraction * 100)}% of image tiles classified as trees by the RandomForest relevance model</div>}
            </div>
            <div className="card" style={{ padding: '.9rem' }}>
              <div className="small muted">Spatial distribution</div>
              {grid ? (
                <>
                  <div className="grid-mini mt1" title="Trees per image region (3×3 grid)">
                    {grid.flat().map((v, i) => (
                      <div key={i} style={{ background: `rgba(22,163,74,${0.12 + 0.78 * (v / gridMax)})`, color: v / gridMax > 0.55 ? '#fff' : '#052e16' }}>{v}</div>
                    ))}
                  </div>
                  <div className="tiny muted mt1">Planting uniformity {Math.round((d.uniformity || 0) * 100)}%</div>
                </>
              ) : <div className="tiny muted">n/a</div>}
            </div>
          </div>
          {!compact && d.crownDiameterPx && (
            <dl className="kv mt1">
              <dt>Median crown size</dt><dd>{d.crownDiameterPx.median} px (p10 {d.crownDiameterPx.p10} · p90 {d.crownDiameterPx.p90})</dd>
              <dt>Crown size consistency</dt><dd>{Math.round((d.sizeConsistency || 0) * 100)}%</dd>
              <dt>Tree density</dt><dd>{d.treesPerMegapixel} trees / megapixel</dd>
              <dt>Image</dt><dd>{d.imageWidth}×{d.imageHeight} px · engine v{d.engineVersion}</dd>
            </dl>
          )}
          {showMap && p.latitude != null && (
            <div className="mt1">
              <div className="small muted mb1">Plantation location (satellite view):</div>
              <MapView key={`${p.latitude},${p.longitude}`} height={200} markers={[{ lat: p.latitude, lng: p.longitude, label: `${p.treeCount} trees reported` }]} />
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
