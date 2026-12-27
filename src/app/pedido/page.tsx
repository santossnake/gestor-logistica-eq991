'use client';

import React, { useState, useEffect } from 'react';
import { Calendar, Clock, MapPin, FileText, User, Mail, Shield, Truck, CheckCircle2, AlertCircle } from 'lucide-react';
import { getStoredMilitaryProfile, saveMilitaryProfile, MilitaryProfile, POSTOS_FORCA_AEREA } from '@/lib/utils/cookies';
import { supabase } from '@/lib/supabase/client';

export default function PedidoPage() {
  const [profile, setProfile] = useState<MilitaryProfile>({
    nip: '',
    nome: '',
    posto: 'TEN',
    email: ''
  });

  const [dataInicio, setDataInicio] = useState<string>('');
  const [dataFim, setDataFim] = useState<string>('');
  const [destino, setDestino] = useState<string>('');
  const [motivo, setMotivo] = useState<string>('');
  const [necessitaReboque, setNecessitaReboque] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedSuccess, setSubmittedSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    const stored = getStoredMilitaryProfile();
    setProfile({
      ...stored,
      posto: stored.posto || 'TEN'
    });

    const now = new Date();
    const future = new Date(now.getTime() + 2 * 3600000);
    const toLocalInput = (d: Date) => {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    setDataInicio(toLocalInput(now));
    setDataFim(toLocalInput(future));
  }, []);

  const handleDataInicioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDataInicio(val);
    if (val) {
      const startDate = new Date(val);
      if (!isNaN(startDate.getTime())) {
        const autoEnd = new Date(startDate.getTime() + 2 * 3600000);
        const pad = (n: number) => String(n).padStart(2, '0');
        setDataFim(
          `${autoEnd.getFullYear()}-${pad(autoEnd.getMonth() + 1)}-${pad(autoEnd.getDate())}T${pad(autoEnd.getHours())}:${pad(autoEnd.getMinutes())}`
        );
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!profile.nip.trim() || !profile.nome.trim() || !profile.email.trim() || !destino.trim() || !motivo.trim()) {
      setErrorMessage('Por favor preencha todos os campos obrigatórios.');
      return;
    }

    if (new Date(dataFim) <= new Date(dataInicio)) {
      setErrorMessage('A data/hora de fim deve ser posterior à data/hora de início.');
      return;
    }

    setIsSubmitting(true);
    saveMilitaryProfile(profile);

    try {
      const payload = {
        nome_utilizador: profile.nome.trim(),
        nip: profile.nip.trim(),
        posto: profile.posto || 'TEN',
        email: profile.email.trim(),
        data_inicio: new Date(dataInicio).toISOString(),
        data_fim: new Date(dataFim).toISOString(),
        destino: destino.trim(),
        motivo: motivo.trim(),
        necessita_reboque: necessitaReboque,
        estado_pedido: 'PENDENTE'
      };

      const { error } = await supabase.from('pedidos').insert([payload]);
      if (error) throw new Error(error.message);

      // Notificação por email (não bloqueia em caso de erro)
      fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'CONFIRMACAO_PEDIDO',
          emailDestinatario: profile.email.trim(),
          nip: profile.nip.trim(),
          nome: `${profile.posto} ${profile.nome}`,
          destino: destino.trim(),
          dataInicio,
          dataFim,
          necessitaReboque
        })
      }).catch(() => {});

      setSubmittedSuccess(true);
      setDestino('');
      setMotivo('');
      setNecessitaReboque(false);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao submeter pedido de viatura.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 py-2">
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100 uppercase tracking-wider">
              Pedir / Reservar Viatura
            </h1>
            <p className="text-xs text-slate-400">
              Submeta o seu pedido de reserva para aprovação pela Logística da Esquadra 991.
            </p>
          </div>
        </div>
      </div>

      {submittedSuccess && (
        <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-200 text-xs flex items-start space-x-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Pedido registado com sucesso!</p>
            <p className="text-emerald-300/80 mt-0.5">
              A Logística irá validar a disponibilidade da frota e aprovar a reserva.
            </p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-6 rounded-2xl glass-panel border border-slate-800 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Posto *</label>
            <div className="relative">
              <Shield className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <select
                value={profile.posto}
                onChange={(e) => setProfile({ ...profile, posto: e.target.value })}
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
              >
                {POSTOS_FORCA_AEREA.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Nome do Militar *</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                required
                value={profile.nome}
                onChange={(e) => setProfile({ ...profile, nome: e.target.value })}
                placeholder="Ex: João Silva"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">NIP *</label>
            <input
              type="text"
              required
              value={profile.nip}
              onChange={(e) => setProfile({ ...profile, nip: e.target.value })}
              placeholder="Ex: 138452-G"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm font-mono focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Email Institucional *</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                placeholder="nome@emfa.gov.pt"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1 flex items-center space-x-1">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Data/Hora Início *</span>
            </label>
            <input
              type="datetime-local"
              required
              value={dataInicio}
              onChange={handleDataInicioChange}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm font-mono focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1 flex items-center space-x-1">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Data/Hora Fim Prevista *</span>
            </label>
            <input
              type="datetime-local"
              required
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm font-mono focus:border-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Destino *</label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              required
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              placeholder="Ex: BA1 Sintra / Lisboa"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Motivo / Missão *</label>
          <div className="relative">
            <FileText className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <textarea
              required
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Descreva brevemente o serviço ou missão..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:border-emerald-500"
            />
          </div>
        </div>

        <label className="flex items-center space-x-3 p-3 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700">
          <input
            type="checkbox"
            checked={necessitaReboque}
            onChange={(e) => setNecessitaReboque(e.target.checked)}
            className="w-4 h-4 rounded accent-emerald-500"
          />
          <Truck className="w-4 h-4 text-amber-400" />
          <span className="text-xs text-slate-200 font-medium">
            Necessito de viatura equipada com gancho de reboque
          </span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm uppercase tracking-wider shadow-lg transition-all"
        >
          {isSubmitting ? 'A submeter pedido...' : 'Submeter Pedido de Reserva'}
        </button>
      </form>
    </div>
  );
}
