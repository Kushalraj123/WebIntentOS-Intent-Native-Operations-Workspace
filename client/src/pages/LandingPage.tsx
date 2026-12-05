import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Brain,
  CheckCircle2,
  Database,
  GitCompare,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { API_BASE } from '../lib/api';

const CAPABILITIES = [
  {
    icon: GitCompare,
    title: 'Shortest-Valid-Workflow Engine',
    desc: 'Graph-based capability planner evaluates the governed Action Registry, prunes redundant steps, and proves action-count savings.'
  },
  {
    icon: Brain,
    title: 'Structured AI Intent Engine',
    desc: 'Extracts goals, entities, date ranges, risks, and missing parameters into Zod-validated schemas without raw DB access.'
  },
  {
    icon: ShieldCheck,
    title: 'Permission-Aware RBAC',
    desc: 'Enforces ADMIN, MANAGER, ANALYST, and STAFF roles at both planning and execution time with immutable audit logs.'
  },
  {
    icon: Database,
    title: 'Before/After State Verification',
    desc: 'Never claims success blindly — re-reads MongoDB documents and generated report files on disk to verify every state change.'
  },
  {
    icon: Activity,
    title: 'Intelligent Ambiguity Recovery',
    desc: 'Detects ambiguous entities, pauses safely in WAITING_FOR_INPUT, asks for user clarification, and resumes cleanly.'
  },
  {
    icon: Terminal,
    title: 'Dual Traditional + Intent UI',
    desc: '14 full-stack operational modules share the exact same MongoDB state with the AI Command Center and React Flow monitor.'
  }
];

const DEMO_SCENARIOS = [
  {
    badge: 'Demo 1',
    title: 'Product Intelligence',
    prompt: '"Compare these three products by price, stock and sales."',
    result: '1-action batch comparison vs 3-action unoptimized baseline (67% fewer steps).'
  },
  {
    badge: 'Demo 2',
    title: 'Payment Investigation',
    prompt: '"Find why payment PAY-1004 failed."',
    result: 'Correlates PAY-1004, ORD-1004, and CARD_3DS_DECLINED gateway trace in one query.'
  },
  {
    badge: 'Demo 3',
    title: 'Automated Sales Report',
    prompt: '"Prepare last month\'s sales report and export it."',
    result: 'Parses relative dates, aggregates MongoDB orders, and exports downloadable CSV/XLSX.'
  },
  {
    badge: 'Demo 4',
    title: 'RBAC Security Block',
    prompt: '"Change the price of product P-1001 to ₹1."',
    result: 'Blocks ANALYST pre-execution, keeps price untouched, and records an immutable audit event.'
  },
  {
    badge: 'Demo 5',
    title: 'Intelligent Recovery',
    prompt: '"Update the stock of headphones to 50."',
    result: 'Detects 3 matching headphone SKUs, asks user to clarify, updates DB, and verifies stock = 50.'
  }
];

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const workspaceTarget = user ? '/app' : '/login';

  useEffect(() => {
    fetch(`${API_BASE}/health`).catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen bg-obsidian-950 text-slate-100 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(59,130,246,0.18),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(34,211,238,0.14),_transparent_50%)] pointer-events-none" />

      {/* Public Navbar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-obsidian-950/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={38} className="shrink-0 drop-shadow-[0_0_12px_rgba(34,211,238,0.28)]" />
            <div>
              <div className="font-bold text-sm tracking-tight text-white">WebIntentOS</div>
              <div className="text-[10px] font-medium text-cyanpulse-400">Intent-Native Engine</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#demos"
              className="hidden sm:inline-block text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              Live Demos
            </a>
            <a
              href="#architecture"
              className="hidden sm:inline-block text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              Capabilities
            </a>
            <Link
              to={workspaceTarget}
              className="px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-electric-600 to-cyanpulse-500 hover:from-electric-500 hover:to-cyanpulse-400 text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow transition-all whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="sm:hidden">{user ? 'Workspace' : 'Sign In'}</span>
              <span className="hidden sm:inline">{user ? 'Open Workspace' : 'Sign In to Workspace'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-16 space-y-12 sm:space-y-16">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-3xl mx-auto space-y-5 sm:space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-electric-500/15 border border-electric-500/30 text-electric-400 text-[11px] sm:text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            SpectoV National Hackathon 2026 • SNH-WD-05
          </div>

          <h1 className="text-2xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Stop navigating websites.
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-electric-400 via-cyanpulse-400 to-emerald-400 mt-1">
              Start achieving goals.
            </span>
          </h1>

          <p className="text-xs sm:text-base text-slate-400 leading-relaxed">
            WebIntentOS converts natural-language business objectives into the <strong className="text-slate-200">shortest valid interaction workflow</strong>, validates RBAC permissions, executes real MongoDB operations, verifies state before-and-after, and visualizes every step in React Flow.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
            <Link
              to={workspaceTarget}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-electric-600 to-cyanpulse-500 hover:from-electric-500 hover:to-cyanpulse-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-glow transition-all"
            >
              <Zap className="w-4 h-4" />
              Launch Operations Workspace
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#demos"
              className="px-5 py-3 rounded-xl border border-slate-700 hover:border-electric-500/60 bg-obsidian-900/80 text-slate-200 text-sm font-semibold text-center transition-all"
            >
              Explore 5 Live Demos
            </a>
          </div>
        </motion.section>

        {/* Capabilities Grid */}
        <section id="architecture" className="space-y-6">
          <div className="text-center">
            <h2 className="text-xl sm:text-2xl font-bold text-white">Engineered Beyond Chatbots</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Deterministic planning, strict security governance, and real state mutations across 14 modules.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="p-5 rounded-2xl bg-obsidian-900/85 border border-slate-800 hover:border-electric-500/40 transition-colors space-y-2.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-electric-500/15 border border-electric-500/30 flex items-center justify-center text-cyanpulse-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-white">{cap.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5 Hackathon Demos Preview */}
        <section id="demos" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-white">5 Built-In Verification Scenarios</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Sign in with any role persona (`ADMIN`, `MANAGER`, `ANALYST`, `STAFF`) to run them live.
              </p>
            </div>
            <Link
              to={workspaceTarget}
              className="px-4 py-2 rounded-xl border border-electric-500/40 bg-electric-500/10 text-electric-400 hover:bg-electric-500/20 text-xs font-semibold flex items-center gap-1.5"
            >
              {user ? 'Open Workspace' : 'Sign In to Try Live'} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {DEMO_SCENARIOS.map((demo) => (
              <div
                key={demo.badge}
                className="p-4 rounded-2xl bg-obsidian-900/90 border border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-cyanpulse-500/15 text-cyanpulse-400 text-[10px] font-bold">
                    {demo.badge}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-sm font-bold text-white">{demo.title}</div>
                <div className="text-xs font-mono text-electric-400 bg-obsidian-950 p-2 rounded-lg border border-slate-800">
                  {demo.prompt}
                </div>
                <p className="text-xs text-slate-400">{demo.result}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
