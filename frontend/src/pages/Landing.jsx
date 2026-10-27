import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';

// Public marketing / about page shown before login.
export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (user) { navigate('/'); return; }
    api.get('/stats/public').then((r) => setStats(r.data)).catch(() => {});
  }, [user]);

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="brand"><span className="leaf">🌳</span> EcoTrust</div>
        <div className="flex">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <Link to="/login" className="btn ghost small">Sign In</Link>
          <Link to="/register" className="btn small">Get Started</Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-inner">
          <div className="eyebrow">🤖 AI-verified · 📍 Geo-tagged · 🔍 Fraud-resistant</div>
          <h1>Verified carbon reporting you can actually trust.</h1>
          <p>
            EcoTrust connects NGOs, donors and government agencies on one transparent
            platform — with AI-verified tree plantations, satellite-backed geo evidence,
            survival tracking and fraud detection.
          </p>
          <div className="flex" style={{ gap: '.8rem', justifyContent: 'center' }}>
            <Link to="/register" className="btn">Get Started — it's free</Link>
            <Link to="/login" className="btn ghost">Sign In</Link>
          </div>
          {stats && (
            <div className="landing-stats">
              <div><b>{stats.treesPlanted.toLocaleString()}</b><span>Trees verified</span></div>
              <div><b>{stats.co2Tonnes}</b><span>Tonnes CO₂/yr</span></div>
              <div><b>{stats.ngos}</b><span>NGO partners</span></div>
              <div><b>PKR {stats.donationsTotal.toLocaleString()}</b><span>Donated</span></div>
            </div>
          )}
        </div>
      </section>

      <section id="how" className="landing-section">
        <h2>How it works</h2>
        <div className="grid cols-4">
          <div className="landing-step"><div className="step-n">1</div><b>NGOs onboard</b><p>Register, upload verification documents and get admin-approved.</p></div>
          <div className="landing-step"><div className="step-n">2</div><b>Capture the field</b><p>Upload GPS-tagged plantation photos and videos — even offline.</p></div>
          <div className="landing-step"><div className="step-n">3</div><b>AI verifies</b><p>Our engine counts tree crowns, flags fakes and scores confidence.</p></div>
          <div className="landing-step"><div className="step-n">4</div><b>Donors see impact</b><p>Every contribution maps to verified, surviving trees and CO₂.</p></div>
        </div>
      </section>

      <section id="features" className="landing-section alt">
        <h2>Built for transparency</h2>
        <div className="grid cols-3">
          <div className="card lift"><h3>🤖 AI Verification</h3><p className="muted small">Automatic tree counting, density heatmaps and fraud/irrelevant-image detection on every submission.</p></div>
          <div className="card lift"><h3>🛰️ Satellite Evidence</h3><p className="muted small">Interactive satellite maps pin every plantation site with photo proof.</p></div>
          <div className="card lift"><h3>🌱 Survival Tracking</h3><p className="muted small">Follow-up monitoring, comparative analysis and automated low-survival alerts.</p></div>
          <div className="card lift"><h3>💚 Donor Dashboards</h3><p className="muted small">Contribution history mapped to real, verified outcomes with milestone updates.</p></div>
          <div className="card lift"><h3>🏅 Trust Scoring</h3><p className="muted small">Every NGO earns a transparent 0–100 credibility score with a fraud-risk rating and trend.</p></div>
          <div className="card lift"><h3>📈 Reports &amp; Forecasts</h3><p className="muted small">KPI dashboards, AI trend forecasts, audit logs and PDF/Excel exports.</p></div>
        </div>
      </section>

      <section className="landing-cta">
        <h2>Ready to make a verified impact?</h2>
        <Link to="/register" className="btn">Create your account</Link>
      </section>

      <footer className="landing-footer">
        <p>EcoTrust Carbon Footprint Optimizer — SZABIST University FYP.</p>
      </footer>
    </div>
  );
}
