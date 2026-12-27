'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Route,
  AlertTriangle,
  Building,
  LogOut,
  BookOpen
} from 'lucide-react';
import { getAdminSession, clearAdminSession } from '@/lib/utils/cookies';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [trigrama, setTrigrama] = useState<string>('');

  useEffect(() => {
    const session = getAdminSession();
    if (!session.isAuthenticated) {
      router.push('/login');
    } else {
      setIsAuthenticated(true);
      setTrigrama(session.trigrama);
    }
  }, [router]);

  const handleLogout = () => {
    clearAdminSession();
    router.push('/login');
  };

  if (!isAuthenticated) {
    return (
      <div className="py-20 text-center text-xs font-mono text-slate-400">
        A verificar credenciais do Backoffice...
      </div>
    );
  }

  const navItems = [
    { name: 'Frota & Operações', href: '/admin', icon: LayoutDashboard },
    { name: 'Reservas', href: '/admin/reservas', icon: Calendar },
    { name: 'Histórico & Combustível', href: '/admin/movimentos', icon: Route },
    { name: 'Anomalias', href: '/admin/anomalias', icon: AlertTriangle },
    { name: 'Cedências & Equipa', href: '/admin/emprestimos', icon: Building },
    { name: 'Manual', href: '/manual', icon: BookOpen }
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-2 print:hidden">
        <div className="flex items-center space-x-2 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center space-x-2 transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-md font-bold'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>

        <button
          onClick={handleLogout}
          className="px-3 py-2 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-300 text-xs font-mono font-bold flex items-center space-x-1.5 transition-colors flex-shrink-0"
          title="Terminar Sessão de Logística"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sair ({trigrama || 'LOG'})</span>
        </button>
      </div>

      <div>{children}</div>
    </div>
  );
}
