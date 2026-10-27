// Thumbnails of all evidence attached to a plantation record: primary photo,
// extra photos and optional videos (scope: photo/video evidence upload).
export default function EvidenceGallery({ plantation: p, includePrimary = false }) {
  const items = [
    includePrimary && p.imageUrl && { kind: 'img', url: p.imageUrl, tag: 'primary' },
    ...(p.extraImages || []).map((u) => ({ kind: 'img', url: u, tag: 'photo' })),
    ...(p.videos || []).map((u) => ({ kind: 'video', url: u, tag: 'video' })),
  ].filter(Boolean);
  if (items.length === 0) return null;
  return (
    <div className="media-grid mt1">
      {items.map((m, i) => (
        <a key={i} className="thumb" href={m.url} target="_blank" rel="noreferrer" title={`Open ${m.tag}`}>
          {m.kind === 'img'
            ? <img src={m.url} alt={m.tag} loading="lazy" />
            : <video src={m.url} muted controls preload="metadata" />}
          <span className="tag">{m.tag}</span>
        </a>
      ))}
    </div>
  );
}
