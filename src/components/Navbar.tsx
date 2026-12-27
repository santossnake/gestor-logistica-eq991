'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Shield, Car, Calendar, User, Lock, Radio, Menu, X, BookOpen } from 'lucide-react';
import { getStoredMilitaryProfile, getAdminSession, MilitaryProfile } from '@/lib/utils/cookies';

export function Navbar() {
  const pathname = usePathname();
  const [profile, setProfile] = useState<MilitaryProfile>({ nip: '', nome: '', posto: '', email: '' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [adminTrigrama, setAdminTrigrama] = useState<string>('');

  useEffect(() => {
    setProfile(getStoredMilitaryProfile());
    const session = getAdminSession();
    setAdminTrigrama(session.isAuthenticated ? session.trigrama : '');
  }, [pathname]);

  const driverBadge = profile.trigramaOuCondutor || (profile.nome ? `${profile.posto || ''} ${profile.nome.split(' ')[0]}`.trim() : '');

  return (
    <header className="sticky top-0 z-50 glass-panel border-b border-slate-800 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/recomendada" className="flex items-center space-x-3 group">
            <div className="w-10 h-10 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-base sm:text-lg tracking-wider text-slate-100 uppercase">ESQUADRA 991</span>
                <span className="px-2 py-0.5 text-[10px] sm:text-xs font-semibold rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  FROTA v2
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-slate-400 font-mono">FORÇA AÉREA PORTUGUESA</p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center space-x-1">
            <Link
              href="/recomendada"
              className={`px-3 py-2 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${
                pathname === '/recomendada' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Car className="w-4 h-4 text-emerald-400" />
              <span>Frota & Recomendada</span>
            </Link>

            <Link
              href="/pedido"
              className={`px-3 py-2 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${
                pathname === '/pedido' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>Pedir Viatura</span>
            </Link>

            <Link
              href="/manual"
              className={`px-3 py-2 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${
                pathname === '/manual' ? 'bg-purple-950/80 text-purple-200 border border-purple-500/40' : 'text-purple-300 hover:text-purple-200 hover:bg-purple-950/60'
              }`}
            >
              <BookOpen className="w-4 h-4 text-purple-400" />
              <span>Manual</span>
            </Link>

            <Link
              href="/admin"
              className={`px-3 py-2 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${
                pathname?.startsWith('/admin') ? 'bg-amber-950/60 text-amber-200 border border-amber-500/40' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Lock className="w-4 h-4 text-amber-400" />
              <span>Backoffice{adminTrigrama ? ` (${adminTrigrama})` : ''}</span>
            </Link>
          </nav>

          <div className="flex items-center space-x-2 sm:space-x-3">
            {driverBadge ? (
              <div className="hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-xs text-slate-300 font-mono">
                <User className="w-3.5 h-3.5 text-emerald-400" />
                <span>{driverBadge}</span>
                {profile.nip && profile.nip !== 'N/D' && (
                  <span className="text-emerald-400 font-bold">[{profile.nip}]</span>
                )}
              </div>
            ) : (
              <div className="hidden sm:flex items-center space-x-1.5 text-xs text-slate-400 font-mono">
                <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                <span>EM TEMPO REAL</span>
              </div>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Abrir Menu de Navegação"
              className="md:hidden p-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:text-emerald-400 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-6 h-6 text-emerald-400" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden bg-slate-950/95 border-b border-slate-800 px-4 pt-3 pb-5 space-y-2 shadow-2xl">
          {driverBadge && (
            <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center space-x-2 text-xs font-mono text-slate-300 mb-2">
              <User className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <div>
                <span className="block font-bold text-white">{driverBadge}</span>
                {profile.nip && profile.nip !== 'N/D' && (
                  <span className="text-emerald-400">NIP: {profile.nip}</span>
                )}
              </div>
            </div>
          )}

          <Link
            href="/recomendada"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-100 text-sm font-semibold flex items-center space-x-3 border border-slate-800"
          >
            <Car className="w-5 h-5 text-emerald-400" />
            <span>Frota & Viatura Recomendada</span>
          </Link>

          <Link
            href="/pedido"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-100 text-sm font-semibold flex items-center space-x-3 border border-slate-800"
          >
            <Calendar className="w-5 h-5 text-blue-400" />
            <span>Pedir / Reservar Viatura</span>
          </Link>

          <Link
            href="/manual"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full px-4 py-3 rounded-xl bg-purple-950/60 hover:bg-purple-900 text-purple-200 text-sm font-semibold flex items-center space-x-3 border border-purple-500/40"
          >
            <BookOpen className="w-5 h-5 text-purple-400" />
            <span>Manual de Utilização</span>
          </Link>

          <Link
            href="/admin"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-100 text-sm font-semibold flex items-center space-x-3 border border-slate-800"
          >
            <Lock className="w-5 h-5 text-amber-400" />
            <span>Backoffice Logística</span>
          </Link>
        </div>
      )}
    </header>
  );
}
