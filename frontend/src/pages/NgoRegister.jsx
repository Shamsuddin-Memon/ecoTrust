import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useToast } from '../toast';

// Fig 5.4: NGO Registration
export default function NgoRegister() {
  const [form, setForm] = useState({ name: '', location: '', contact: '', mission: '' });
  const [file, setFile] = useState(null);
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    api.get('/ngos/mine').then((r) => setExisting(r.data.ngo)).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError(''); setMsg('');
    if (!file) { setError('Please attach a verification document'); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append('document', file);
      const res = await api.post('/ngos', fd);
      setMsg(res.data.message);
      setExisting(res.data.ngo);
      toast('NGO application submitted for admin review.', 'success');
    } catch (err) {
      const m = errMsg(err);
      setError(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  if (existing) {
    return (
      <>
        <h1 className="page-title">NGO Registration</h1>
        <div className="card" style={{ maxWidth: 640 }}>
          <div className="flex between">
            <h3>{existing.name}</h3>
            <span className={`badge ${existing.status}`}>{existing.status}</span>
          </div>
          <p className="muted small mt1">{existing.mission}</p>
          <p className="small mt1"><b>Location:</b> {existing.location}<br /><b>Contact:</b> {existing.contact}</p>
          {existing.status === 'pending' && <div className="alert info mt1">Your application is being reviewed by an administrator. You will be notified of the decision.</div>}
          {existing.status === 'approved' && <div className="alert success mt1">Your NGO is a verified partner! Sign out and back in if you do not yet see NGO tools.</div>}
          {existing.status === 'rejected' && <div className="alert error mt1">Your application was rejected. Please contact support.</div>}
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="page-title">NGO Registration</h1>
      <p className="page-sub">Apply to become a verified EcoTrust NGO partner with access to fundraising and field tools.</p>
      {error && <div className="alert error">{error}</div>}
      {msg && <div className="alert success">{msg}</div>}
      <form className="card" style={{ maxWidth: 640 }} onSubmit={submit}>
        <div className="field">
          <label>NGO Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="e.g. Green Roots Pakistan" />
        </div>
        <div className="field">
          <label>Location (City, Country)</label>
          <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required placeholder="Islamabad, Pakistan" />
        </div>
        <div className="field">
          <label>Contact Number / Email</label>
          <input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} required placeholder="contact@ngo.org" />
        </div>
        <div className="field">
          <label>Mission and Vision</label>
          <textarea rows={4} value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} required maxLength={500} placeholder="Explain your environmental objectives and impact…" />
        </div>
        <div className="field">
          <label>Verification Document</label>
          <input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files[0])} />
          <div className="hint">Upload your official registration certificate (PDF, DOC, DOCX, JPG or PNG).</div>
        </div>
        <button className="btn block" disabled={busy}>{busy ? 'Submitting…' : 'Submit Application'}</button>
      </form>
    </>
  );
}
