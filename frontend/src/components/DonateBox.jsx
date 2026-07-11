import { useState } from 'react';
import api, { errMsg, refreshNotifications } from '../api';
import { useToast } from '../toast';

/**
 * Donation flow with a bank-transfer step (mock, for the university demo):
 *   1. amount  - donor enters amount + optional message
 *   2. bank    - platform shows the deposit account details + a reference
 *   3. done    - visible success receipt after the donation is recorded
 */

// Sample platform trust-account details (demo data - not a real account).
const BANK = {
  bank: 'Meezan Bank Ltd.',
  title: 'EcoTrust Pakistan (Project Trust Account)',
  account: '0123-4567890123',
  iban: 'PK36 MEZN 0001 2345 6789 0123',
  branch: 'Blue Area Branch, Islamabad',
};

export default function DonateBox({ projectId, projectTitle, onDone }) {
  const { toast } = useToast();
  const [step, setStep] = useState('amount');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [reference] = useState(() => 'ECO-' + Math.random().toString(36).slice(2, 8).toUpperCase());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);

  function toBank(e) {
    e.preventDefault();
    setError('');
    if (!amount || Number(amount) < 1) { setError('Enter a valid amount.'); return; }
    setStep('bank');
  }

  async function confirmDeposit() {
    setError(''); setBusy(true);
    try {
      const res = await api.post('/donations', { projectId, amount, message });
      setReceipt({ ...res.data.donation, reference });
      setStep('done');
      toast(`Thank you! Your donation of PKR ${Number(amount).toLocaleString()} was recorded.`, 'success', 6000);
      refreshNotifications();
      onDone?.();
    } catch (err) {
      const m = errMsg(err);
      setError(m); toast(m, 'error');
    } finally { setBusy(false); }
  }

  function reset() {
    setStep('amount'); setAmount(''); setMessage(''); setReceipt(null); setError('');
  }

  if (step === 'done' && receipt) {
    return (
      <div className="card mb1" style={{ borderColor: 'var(--green-500)' }}>
        <h3>✅ Donation Successful</h3>
        <div className="alert success">Thank you for supporting <b>{projectTitle}</b>! Your contribution is now tracked on your dashboard.</div>
        <table className="data" style={{ marginTop: '.5rem' }}>
          <tbody>
            <tr><td className="muted">Reference</td><td><b>{receipt.reference}</b></td></tr>
            <tr><td className="muted">Amount</td><td><b>PKR {receipt.amount.toLocaleString()}</b></td></tr>
            <tr><td className="muted">Project</td><td>{projectTitle}</td></tr>
            <tr><td className="muted">Date</td><td>{new Date(receipt.createdAt).toLocaleString()}</td></tr>
            <tr><td className="muted">Receipt ID</td><td>{receipt._id}</td></tr>
          </tbody>
        </table>
        <button className="btn ghost mt1" onClick={reset}>Make another donation</button>
      </div>
    );
  }

  if (step === 'bank') {
    return (
      <div className="card mb1">
        <h3>🏦 Complete Your Deposit</h3>
        <p className="small muted">Transfer <b>PKR {Number(amount).toLocaleString()}</b> to the EcoTrust trust account below, then confirm. Use the reference so we can match your deposit.</p>
        {error && <div className="alert error">{error}</div>}
        <table className="data mt1">
          <tbody>
            <tr><td className="muted">Bank</td><td>{BANK.bank}</td></tr>
            <tr><td className="muted">Account Title</td><td>{BANK.title}</td></tr>
            <tr><td className="muted">Account Number</td><td>{BANK.account}</td></tr>
            <tr><td className="muted">IBAN</td><td>{BANK.iban}</td></tr>
            <tr><td className="muted">Branch</td><td>{BANK.branch}</td></tr>
            <tr><td className="muted">Amount</td><td><b>PKR {Number(amount).toLocaleString()}</b></td></tr>
            <tr><td className="muted">Payment Reference</td><td><b>{reference}</b></td></tr>
          </tbody>
        </table>
        <p className="hint mt1">Demo note: this is a sample account for the university project — no real transfer is required.</p>
        <div className="flex mt1">
          <button className="btn" onClick={confirmDeposit} disabled={busy}>
            {busy ? 'Recording…' : 'I have completed the deposit'}
          </button>
          <button className="btn ghost" onClick={() => setStep('amount')} disabled={busy}>Back</button>
        </div>
      </div>
    );
  }

  return (
    <form className="card mb1" onSubmit={toBank}>
      <h3>💚 Support this project</h3>
      {error && <div className="alert error">{error}</div>}
      <div className="field mt1">
        <label>Amount (PKR)</label>
        <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="e.g. 5000" />
      </div>
      <div className="field">
        <label>Message (optional)</label>
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300} placeholder="Words of support…" />
      </div>
      <button className="btn block">Continue to Payment</button>
    </form>
  );
}
