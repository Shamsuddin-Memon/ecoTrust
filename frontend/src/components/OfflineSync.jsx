import { useEffect, useState } from 'react';
import { listQueue, syncQueue, OFFLINE_EVENT } from '../offline';
import { useToast } from '../toast';
import { refreshNotifications } from '../api';

/**
 * Top-bar pill showing connectivity + the offline field-capture queue.
 * Auto-syncs when the browser comes back online.
 */
export default function OfflineSync() {
  const [online, setOnline] = useState(navigator.onLine);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  async function refresh() { setCount((await listQueue()).length); }

  async function sync(auto = false) {
    if (busy) return;
    setBusy(true);
    try {
      const results = await syncQueue();
      const ok = results.filter((r) => r.ok).length;
      const failed = results.length - ok;
      if (ok) toast(`${auto ? 'Back online - ' : ''}synced ${ok} offline field submission${ok > 1 ? 's' : ''} and ran AI verification.`, 'success', 6000);
      if (failed) toast(`${failed} queued submission${failed > 1 ? 's' : ''} could not be synced yet.`, 'error');
      if (ok) refreshNotifications();
      window.dispatchEvent(new Event('ecotrust:refresh-plantations'));
    } finally { setBusy(false); refresh(); }
  }

  useEffect(() => {
    refresh();
    const on = () => { setOnline(true); listQueue().then((q) => { if (q.length) sync(true); }); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener(OFFLINE_EVENT, refresh);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener(OFFLINE_EVENT, refresh);
    };
  }, []);

  if (online && count === 0) return null;
  return (
    <div className={`sync-pill ${online ? '' : 'offline'}`} title={online ? 'Connected' : 'You are offline - field data is saved locally'}>
      <span className="dot" />
      {online ? 'Online' : 'Offline'}
      {count > 0 && <span>· {count} queued</span>}
      {count > 0 && online && <button onClick={() => sync(false)} disabled={busy}>{busy ? 'Syncing…' : 'Sync now'}</button>}
    </div>
  );
}
