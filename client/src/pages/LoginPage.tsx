import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

const DEMO_PERSONAS = [
  {
    email: 'admin@webintentos.io',
    role: 'ADMIN',
    name: 'Aarav Mehta',
    desc: 'Full system control, high-risk approvals & RBAC administration',
    badge: 'bg-electric-500/20 text-electric-400 border-electric-500/40'
  },
  {
    email: 'manager@webintentos.io',
    role: 'MANAGER',
    name: 'Priya Nair',
    desc: 'Operations, inventory, orders, product pricing & report exports',
    badge: 'bg-cyanpulse-500/20 text-cyanpulse-400 border-cyanpulse-500/40'
  },
  {
    email: 'analyst@webintentos.io',
    role: 'ANALYST',
    name: 'Rohan Kulkarni',
    desc: 'Read-only BI, comparisons & exports (Demo 4 blocks unauthorized mutations)',
    badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40'
  },
  {
    email: 'staff@webintentos.io',
    role: 'STAFF',
    name: 'Sneha Verma',
    desc: 'Warehouse inventory stock adjustments & order fulfillment status',
    badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
  }
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@webintentos.io');
  const [password, setPassword] = useState('Demo@2026');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);

  useEffect(() => {
    if (!submitting) {
      setWakingServer(false);
      return;
    }
    const timer = setTimeout(() => setWakingServer(true), 3500);
    return () => clearTimeout(timer);
  }, [submitting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (personaEmail: string) => {
    setEmail(personaEmail);
    setPassword('Demo@2026');
    setError('');
    setSubmitting(true);
    try {
      await login(personaEmail, 'Demo@2026');
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-obsidian-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(59,130,246,0.18),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(34,211,238,0.14),_transparent_50%)]" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-5xl grid lg:grid-cols-2 gap-5 sm:gap-6 bg-obsidian-900/90 border border-slate-800 rounded-2xl p-4 sm:p-6 lg:p-8 shadow-2xl backdrop-blur"
      >
        {/* Left Hero */}
        <div className="flex flex-col justify-between space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-electric-500/15 border border-electric-500/30 text-electric-400 text-[11px] sm:text-xs font-semibold mb-4">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              SpectoV National Hackathon 2026 • WD-05
            </div>
            <div className="flex items-center gap-3.5">
              <BrandLogo size={44} className="shrink-0 drop-shadow-[0_0_14px_rgba(59,130,246,0.35)]" />
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                WebIntentOS
                <span className="block text-transparent bg-clip-text bg-gradient-to-r from-electric-400 to-cyanpulse-400 text-sm sm:text-lg mt-0.5 font-semibold">
                  Stop navigating websites. Start achieving goals.
                </span>
              </h1>
            </div>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              An intent-native operations workspace powered by a deterministic Shortest-Valid-Workflow Planner,
              strict backend RBAC enforcement, before-and-after MongoDB state verification, and intelligent ambiguity recovery.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              One-Click Role Sign-In (Password: <code className="text-cyanpulse-400">Demo@2026</code>)
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.email}
                  disabled={submitting}
                  onClick={() => quickLogin(p.email)}
                  className="text-left p-3 rounded-xl bg-obsidian-950/90 border border-slate-800 hover:border-electric-500/60 transition-all group"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-white group-hover:text-electric-400">{p.name}</span>
                    <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${p.badge}`}>{p.role}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">{p.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form */}
        <div className="bg-obsidian-950/80 border border-slate-800 rounded-xl p-6 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyanpulse-400" />
              <h2 className="text-lg font-bold text-white">Authenticate to Workspace</h2>
            </div>
            <Link to="/" className="text-xs text-slate-400 hover:text-electric-400 flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Overview
            </Link>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-400 mb-1.5">
                Work Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-obsidian-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-electric-500"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-obsidian-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-electric-500"
                />
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-electric-600 to-cyanpulse-500 hover:from-electric-500 hover:to-cyanpulse-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-glow transition-all disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? (wakingServer ? 'Waking backend server...' : 'Authenticating...') : 'Enter WebIntentOS'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};
