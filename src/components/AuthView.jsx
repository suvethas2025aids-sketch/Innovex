import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import { setStoredToken } from '../utils/api.js';

const DEMO_ACCOUNTS = [
  { label: 'Admin (Executive)', roleBadge: 'Admin', username: 'admin', password: 'Admin@123' },
  { label: 'Inventory Mgr', roleBadge: 'Manager', username: 'inv_mgr', password: 'Nexus@123' },
  { label: 'Procurement Mgr', roleBadge: 'Manager', username: 'proc_mgr', password: 'Nexus@123' },
  { label: 'Transport Mgr', roleBadge: 'Manager', username: 'trans_mgr', password: 'Nexus@123' },
  { label: 'Finance Mgr', roleBadge: 'Manager', username: 'fin_mgr', password: 'Nexus@123' },
  { label: 'Operations Mgr', roleBadge: 'Manager', username: 'ops_mgr', password: 'Nexus@123' },
  { label: 'Inventory Staff', roleBadge: 'Employee', username: 'rahul_inv', password: 'Nexus@123' },
];

export const AuthView = ({ onLoginSuccess, onBackHome }) => {
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please enter your username/email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      setStoredToken(data.token);
      onLoginSuccess(data.user);
    } catch {
      setError('Unable to reach Python authentication server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="nexus-page-bg min-h-screen text-[#091138] flex flex-col justify-center px-4 py-10 relative overflow-hidden">
      <div className="relative z-10 mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 nexus-glass-card rounded-[28px] overflow-hidden flex flex-col">
          <div className="nexus-cta-dark-card px-7 py-5 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <NexusLogoMark className="h-9 w-10 shrink-0" />
              <div>
                <div className="font-display text-lg font-extrabold tracking-wide text-white">
                  NEXUS OPS
                </div>
                <div className="text-[11px] font-medium text-indigo-200">
                  Automate &middot; Coordinate &middot; Optimize
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
          </div>

          <div className="p-7 sm:p-8 flex-1 flex flex-col justify-center">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3.5 py-1 text-[11.5px] font-semibold text-[#4338ca]">
              <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />
              Enterprise RBAC &amp; Activity Monitoring
            </div>

            <h1 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-[#091138]">
              Sign in to{' '}
              <span className="bg-gradient-to-r from-[#7c3aed] via-[#4f46e5] to-[#0ea5e9] bg-clip-text text-transparent">
                Control Tower
              </span>
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#475580]">
              Authenticated with bcrypt + JWT. Every session and 6-agent action is audited in MongoDB.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username or Work Email
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. admin or inventory@nexusops.ai"
                  className="w-full rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm text-[#091138] placeholder:text-slate-400 focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-indigo-200 bg-white pl-4 pr-11 py-2.5 text-sm text-[#091138] placeholder:text-slate-400 focus:border-[#6366f1] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#4f46e5] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="nexus-purple-btn w-full inline-flex items-center justify-center gap-2 rounded-full text-white font-bold text-sm py-3 disabled:opacity-55 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Verifying Credentials...' : 'Sign In Securely'}</span>
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-5 nexus-glass-card rounded-[28px] p-6 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/90 px-3 py-1 text-[11px] font-bold text-[#4f46e5]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Seeded Enterprise Accounts
            </div>
            <h2 className="mt-3 font-display text-base font-bold text-[#091138]">
              Quick Role Test Presets
            </h2>
            <p className="mt-1 text-xs text-[#4b5684]">
              Click any account to fill credentials, then Sign In to access the Admin Console or 6-Agent Control Tower.
            </p>

            <div className="mt-4 space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = identifier.toLowerCase() === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setIdentifier(acc.username);
                      setPassword(acc.password);
                      setError('');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-[#6366f1] bg-indigo-50/95 text-[#091138] shadow-sm'
                        : 'border-indigo-100 bg-white/85 text-[#091138] hover:border-indigo-200 hover:bg-indigo-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserCheck
                        className={`h-4 w-4 shrink-0 ${
                          selected ? 'text-[#6d28d9]' : 'text-indigo-400'
                        }`}
                      />
                      <div className="truncate">
                        <div className="text-xs font-bold truncate">{acc.label}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {acc.username} / {acc.password}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                        acc.roleBadge === 'Admin'
                          ? 'bg-violet-100 text-[#6d28d9] border-violet-200'
                          : acc.roleBadge === 'Manager'
                          ? 'bg-indigo-100 text-[#4338ca] border-indigo-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {acc.roleBadge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-indigo-100 bg-white/80 px-3.5 py-2.5 text-[11px] text-[#475580]">
            Passwords are secured with salted{' '}
            <span className="text-[#5b46f6] font-bold">bcrypt</span> hashes in MongoDB.
          </div>
        </div>
      </div>
    </div>
  );
};
