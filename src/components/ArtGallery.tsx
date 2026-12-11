import { useEffect, useState } from 'react';
import { deleteArtwork, listArtworks, renameArtwork, type SavedArtwork } from '../storage/artGallery';

/** Local-only gallery of captured worlds. Thumbnails use object URLs that are revoked on change. */
export default function ArtGallery({ version }: { version: number }) {
  const [items, setItems] = useState<SavedArtwork[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    listArtworks()
      .then((list) => live && setItems(list))
      .catch(() => live && setError('The local gallery is unavailable in this browser.'));
    return () => {
      live = false;
    };
  }, [version, refresh]);
  useEffect(() => {
    if (!items) return;
    const made = Object.fromEntries(items.map((a) => [a.id, URL.createObjectURL(a.image)]));
    setUrls(made);
    return () => Object.values(made).forEach((u) => URL.revokeObjectURL(u));
  }, [items]);
  if (error) return <p className="quiet">{error}</p>;
  if (!items) return null;
  if (!items.length) return <p className="quiet">Saved artworks stay on this device. None yet.</p>;
  return (
    <ul className="art-gallery" aria-label="My saved artworks">
      {items.map((a) => (
        <li key={a.id}>
          {urls[a.id] && <img src={urls[a.id]} alt={'Artwork: ' + a.name} width="120" height="68" />}
          <div>
            <input
              aria-label="Artwork name"
              defaultValue={a.name}
              maxLength={80}
              onBlur={(e) => e.target.value !== a.name && void renameArtwork(a.id, e.target.value).then(() => setRefresh((r) => r + 1))}
            />
            <small>
              {a.world}
              {a.track ? ' · ' + a.track : ''}
            </small>
            <span className="art-palette" aria-hidden="true">
              {a.palette.slice(0, 12).map((hex, i) => (
                <i key={i} style={{ background: hex }} />
              ))}
            </span>
            <span className="art-row">
              <a href={urls[a.id]} download={(a.name || 'artwork').replace(/[^\w一-鿿-]+/g, '-') + '.png'}>
                Download
              </a>
              <button
                type="button"
                onClick={() => void deleteArtwork(a.id).then(() => setRefresh((r) => r + 1))}
              >
                Delete
              </button>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
