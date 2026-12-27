'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Lock, KeyRound, ArrowRight, UserCheck, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { setAdminSession } from '@/lib/utils/cookies';
import { registarAuditoria } from '@/lib/fleetService';

export default function LoginPage() {
  const [trigramaOuEmail, setTrigramaOuEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const loginInput = trigramaOuEmail.trim().toUpperCase();
    const inputPass = password.trim();

    if (!loginInput || !inputPass) {
      setErrorMsg('Introduza o seu Trigrama (ou email) e a palavra-passe.');
      setLoading(false);
      return;
    }

    try {
      const { data: dbUsers, error } = await supabase.from('utilizadores_logistica').select('*');
      if (error) {
        throw new Error(`Erro ao validar credenciais no Supabase: ${error.message}`);
      }

      const user = (dbUsers || []).find(
        (u: any) =>
          u.trigrama?.trim().toUpperCase() === loginInput ||
          u.email?.trim().toUpperCase() === loginInput
      );

      if (!user) {
        setErrorMsg(`Utilizador [${loginInput}] não encontrado na equipa de Logística.`);
        setLoading(false);
        return;
      }

      if (user.is_ativo === false) {
        setErrorMsg(`A conta [${user.trigrama}] encontra-se desativada. Contacte a chefia da Logística.`);
        setLoading(false);
        return;
      }

      const storedPass = (user.password || '123456').trim();
      if (inputPass !== storedPass) {
        setErrorMsg(`Palavra-passe incorreta para o utilizador [${user.trigrama}].`);
        setLoading(false);
        return;
      }

      setAdminSession(user.trigrama, user.nome);

      await supabase
        .from('utilizadores_logistica')
        .update({ ultimo_acesso: new Date().toISOString() })
        .eq('id', user.id);

      await registarAuditoria(
        user.trigrama,
        'UTILIZADORES',
        'Login no Backoffice',
        `Sessão iniciada por ${user.posto} ${user.nome} [${user.trigrama}].`
      );

      router.push('/admin');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao efetuar autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 px-4 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
          <Shield className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-slate-100 uppercase tracking-wider">
          Backoffice Logística EQ991
        </h1>
        <p className="text-xs text-slate-400 font-mono">Acesso reservado a utilizadores da Logística</p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="p-6 rounded-2xl glass-panel space-y-4 border border-slate-800">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Trigrama ou Email *</label>
          <div className="relative">
            <UserCheck className="w-4 h-4 text-emerald-400 absolute left-3 top-3" />
            <input
              type="text"
              required
              autoComplete="username"
              value={trigramaOuEmail}
              onChange={(e) => setTrigramaOuEmail(e.target.value.toUpperCase())}
              placeholder="Ex: OLV, FER, SIL"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300 font-mono font-bold text-sm focus:border-emerald-500 uppercase"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Palavra-passe *</label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 shadow-lg transition-all"
        >
          <Lock className="w-4 h-4" />
          <span>{loading ? 'A verificar...' : 'Entrar no Backoffice'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
