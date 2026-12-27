'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Route,
  Search,
  Download,
  UserCheck,
  Send,
  Fuel,
  FileText,
  Clock,
  CheckCircle2,
  Mail
} from 'lucide-react';
import { supabase, RegistoMarcha, RegistoAbastecimento } from '@/lib/supabase/client';
import { fetchFleetSnapshot, EnrichedViatura } from '@/lib/fleetService';

type MovTab = 'marchas' | 'ultimo' | 'relatorios';

function AdminMovimentosContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams?.get('tab') as MovTab) || 'marchas';

  const [tab, setTab] = useState<MovTab>(
    ['marchas', 'ultimo', 'relatorios'].includes(initialTab) ? initialTab : 'marchas'
  );
  const [viaturas, setViaturas] = useState<EnrichedViatura[]>([]);
  const [marchas, setMarchas] = useState<RegistoMarcha[]>([]);
  const [abastecimentos, setAbastecimentos] = useState<RegistoAbastecimento[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filtros de marchas
  const [selectedViaturaId, setSelectedViaturaId] = useState<string>('TODAS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'EM_CURSO' | 'CONCLUIDAS'>('TODOS');

  // Último utilizador & notificação
  const [ultimoVtrId, setUltimoVtrId] = useState<string>('');
  const [emailDest, setEmailDest] = useState<string>('');
  const [nipDest, setNipDest] = useState<string>('');
  const [motivoAviso, setMotivoAviso] = useState<string>('Inconformidade de Limpeza / Estado da Viatura');
  const [mensagemAviso, setMensagemAviso] = useState<string>(
    'Exmo. Militar,\n\nSolicita-se a regularização do estado de limpeza/condição da viatura após a última utilização.\n\nCom os melhores cumprimentos,\nLogística EQ991'
  );
  const [sendingEmail, setSendingEmail] = useState<boolean>(false);
  const [emailSuccess, setEmailSuccess] = useState<string>('');

  const loadData = useCallback(async () => {
    try {
      const [snap, mRes, aRes] = await Promise.all([
        fetchFleetSnapshot(),
        supabase.from('registos_marcha').select('*').order('data_saida', { ascending: false }).limit(300),
        supabase.from('registos_abastecimento').select('*').order('registado_at', { ascending: false }).limit(200)
      ]);
      setViaturas(snap.viaturas);
      setMarchas((mRes.data || []) as RegistoMarcha[]);
      setAbastecimentos((aRes.data || []) as RegistoAbastecimento[]);
      if (snap.viaturas.length > 0 && !ultimoVtrId) {
        setUltimoVtrId(snap.viaturas[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [ultimoVtrId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Atualizar destinatário ao escolher viatura no separador Último Utilizador
  const ultimaMarchaViatura = marchas.find((m) => m.viatura_id === ultimoVtrId) || null;
  useEffect(() => {
    if (ultimaMarchaViatura) {
      const idMilitar =
        ultimaMarchaViatura.nip_fim && ultimaMarchaViatura.nip_fim !== 'N/D'
          ? ultimaMarchaViatura.nip_fim
          : ultimaMarchaViatura.nip_inicio || 'N/D';
      setNipDest(idMilitar);
      setEmailDest(idMilitar !== 'N/D' ? `${idMilitar}@emfa.gov.pt` : '');
    } else {
      setNipDest('');
      setEmailDest('');
    }
  }, [ultimoVtrId, ultimaMarchaViatura?.id]);

  const getViatura = (vId: string) => viaturas.find((v) => v.id === vId);

  const marchasFiltradas = marchas.filter((m) => {
    if (selectedViaturaId !== 'TODAS' && m.viatura_id !== selectedViaturaId) return false;
    if (filtroEstado === 'EM_CURSO' && m.data_chegada) return false;
    if (filtroEstado === 'CONCLUIDAS' && !m.data_chegada) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchCond =
        (m.trigrama_ou_condutor_inicio || '').toLowerCase().includes(q) ||
        (m.trigrama_ou_condutor_fim || '').toLowerCase().includes(q) ||
        (m.nip_inicio || '').toLowerCase().includes(q);
      const matchDest = (m.destino_funcao || '').toLowerCase().includes(q);
      const matchPass = (m.passageiros_trigramas || '').toLowerCase().includes(q);
      return matchCond || matchDest || matchPass;
    }
    return true;
  });

  const exportMarchasCSV = () => {
    const headers = [
      'Matricula',
      'CondutorInicio',
      'CondutorFim',
      'Passageiros',
      'Destino',
      'KmInicial',
      'KmFinal',
      'Distancia',
      'DataSaida',
      'DataChegada',
      'LocalViatura',
      'LocalChave'
    ];
    const rows = marchasFiltradas.map((m) => {
      const v = getViatura(m.viatura_id);
      const dist = m.km_final && m.km_inicial ? m.km_final - m.km_inicial : '';
      return [
        v?.matricula || m.viatura_id,
        m.trigrama_ou_condutor_inicio || m.nip_inicio || '',
        m.trigrama_ou_condutor_fim || m.nip_fim || '',
        `"${(m.passageiros_trigramas || '').replace(/"/g, '""')}"`,
        `"${(m.destino_funcao || '').replace(/"/g, '""')}"`,
        m.km_inicial,
        m.km_final || '',
        dist,
        m.data_saida ? new Date(m.data_saida).toLocaleString('pt-PT') : '',
        m.data_chegada ? new Date(m.data_chegada).toLocaleString('pt-PT') : 'EM CURSO',
        `"${(m.localizacao_viatura || '').replace(/"/g, '""')}"`,
        `"${(m.localizacao_chave || '').replace(/"/g, '""')}"`
      ].join(',');
    });

    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `movimentos_eq991_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const exportFrotaCSV = () => {
    const headers = 'Matricula,Modelo,KmAtuais,Estado,NecessitaLimpeza,LocalViatura,LocalChave\n';
    const rows = viaturas
      .map(
        (v) =>
          `${v.matricula},"${v.modelo}",${v.km_atuais},${v.estadoEfetivo},${v.necessita_limpeza},"${v.localizacao_atual_viatura}","${v.localizacao_atual_chave}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_frota_eq991_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const handleEnviarNotificacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailDest.trim()) return;
    setSendingEmail(true);
    setEmailSuccess('');

    try {
      await supabase.from('notificacoes_utilizadores').insert([
        {
          viatura_id: ultimoVtrId || null,
          registo_marcha_id: ultimaMarchaViatura?.id || null,
          nip_destinatario: nipDest || 'N/D',
          email_destinatario: emailDest.trim(),
          motivo: motivoAviso,
          mensagem: mensagemAviso
        }
      ]);

      await fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'INCONFORMIDADE_LIMPEZA',
          emailDestinatario: emailDest.trim(),
          nip: nipDest || 'N/D',
          motivo: motivoAviso,
          mensagem: mensagemAviso
        })
      }).catch(() => {});

      setEmailSuccess(`Notificação registada e enviada para ${emailDest.trim()}.`);
    } finally {
      setSendingEmail(false);
    }
  };

  const totalKmFrota = viaturas.reduce((acc, v) => acc + v.km_atuais, 0);
  const totalLitros = abastecimentos.reduce((acc, a) => acc + Number(a.litros || 0), 0);
  const totalValor = abastecimentos.reduce((acc, a) => acc + Number(a.valor_euros || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'marchas', label: `Movimentos & Marchas (${marchas.length})`, icon: Route },
              { id: 'ultimo', label: 'Último Utilizador & Avisos', icon: UserCheck },
              { id: 'relatorios', label: `Combustível & Relatórios (${abastecimentos.length})`, icon: Fuel }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center space-x-1.5 border transition-colors ${
                  tab === item.id
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs font-mono text-slate-400">A carregar histórico...</div>
      ) : (
        <>
          {/* TAB 1: MOVIMENTOS & MARCHAS */}
          {tab === 'marchas' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl glass-panel border border-slate-800 flex flex-col lg:flex-row items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <select
                    value={selectedViaturaId}
                    onChange={(e) => setSelectedViaturaId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono"
                  >
                    <option value="TODAS">Todas as Viaturas</option>
                    {viaturas.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.matricula}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Condutor, passageiros ou destino..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['TODOS', 'EM_CURSO', 'CONCLUIDAS'] as const).map((est) => (
                    <button
                      key={est}
                      onClick={() => setFiltroEstado(est)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold ${
                        filtroEstado === est ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {est}
                    </button>
                  ))}

                  <button
                    onClick={exportMarchasCSV}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold flex items-center space-x-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl glass-panel border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-mono uppercase">
                    <tr>
                      <th className="px-4 py-3">Viatura</th>
                      <th className="px-4 py-3">Condutor / Passageiros</th>
                      <th className="px-4 py-3">Destino</th>
                      <th className="px-4 py-3">KM</th>
                      <th className="px-4 py-3">Saída / Chegada</th>
                      <th className="px-4 py-3">Entrega</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {marchasFiltradas.map((m) => {
                      const v = getViatura(m.viatura_id);
                      const isActiveOver12h = Boolean(!m.data_chegada && v?.activeMarcha?.id === m.id && v?.isOver12hWarning);
                      const dist = m.km_final && m.km_inicial ? m.km_final - m.km_inicial : null;

                      return (
                        <tr
                          key={m.id}
                          className={
                            isActiveOver12h
                              ? 'bg-orange-950/40 hover:bg-orange-950/60'
                              : !m.data_chegada
                              ? 'bg-blue-950/20 hover:bg-blue-950/30'
                              : 'hover:bg-slate-900/40'
                          }
                        >
                          <td className="px-4 py-3 font-mono font-bold text-white">
                            {v?.matricula || '—'}
                            {!m.data_chegada && (
                              <span
                                className={`block text-[10px] mt-0.5 ${
                                  isActiveOver12h ? 'text-orange-300 font-bold' : 'text-blue-300'
                                }`}
                              >
                                {isActiveOver12h ? `⚠ +12H (${v?.durationInUseLabel})` : 'EM CURSO'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-slate-100">
                              {m.trigrama_ou_condutor_inicio || m.nip_inicio}
                            </span>
                            {m.trigrama_ou_condutor_fim &&
                              m.trigrama_ou_condutor_fim !== m.trigrama_ou_condutor_inicio && (
                                <span className="block text-[10px] text-slate-400">
                                  Entregou: {m.trigrama_ou_condutor_fim}
                                </span>
                              )}
                            {m.passageiros_trigramas && (
                              <span className="block text-[10px] text-emerald-300">
                                Pax: {m.passageiros_trigramas}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-300 max-w-xs truncate">{m.destino_funcao || '—'}</td>
                          <td className="px-4 py-3 font-mono">
                            <span className="text-slate-300">
                              {m.km_inicial.toLocaleString()} &rarr; {m.km_final ? m.km_final.toLocaleString() : '...'}
                            </span>
                            {dist !== null && dist >= 0 && (
                              <span className="block text-[10px] text-emerald-400">+{dist.toLocaleString()} km</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                            <span className="block">{new Date(m.data_saida).toLocaleString('pt-PT')}</span>
                            <span className="block">
                              {m.data_chegada ? new Date(m.data_chegada).toLocaleString('pt-PT') : 'Em curso'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-slate-300">
                            {m.localizacao_viatura || '—'}
                            {m.localizacao_chave && (
                              <span className="block text-slate-400">Chave: {m.localizacao_chave}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: ÚLTIMO UTILIZADOR & AVISOS */}
          {tab === 'ultimo' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-4">
                <h2 className="text-sm font-bold text-white uppercase">Consultar Último Condutor</h2>
                <select
                  value={ultimoVtrId}
                  onChange={(e) => setUltimoVtrId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-sm"
                >
                  {viaturas.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.matricula} &mdash; {v.modelo}
                    </option>
                  ))}
                </select>

                {ultimaMarchaViatura ? (
                  <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Condutor (Saída):</span>
                      <span className="font-bold text-white">
                        {ultimaMarchaViatura.trigrama_ou_condutor_inicio || ultimaMarchaViatura.nip_inicio}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Condutor (Entrega):</span>
                      <span className="font-bold text-emerald-300">
                        {ultimaMarchaViatura.trigrama_ou_condutor_fim || 'Em curso'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Destino:</span>
                      <span className="text-slate-200">{ultimaMarchaViatura.destino_funcao || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Data Saída:</span>
                      <span className="font-mono text-slate-300">
                        {new Date(ultimaMarchaViatura.data_saida).toLocaleString('pt-PT')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Combustível na Entrega:</span>
                      <span className="font-mono text-amber-300">
                        {ultimaMarchaViatura.nivel_combustivel || '—'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 font-mono">Sem registos de marcha para esta viatura.</p>
                )}
              </div>

              <form
                onSubmit={handleEnviarNotificacao}
                className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-4"
              >
                <h2 className="text-sm font-bold text-white uppercase flex items-center space-x-2">
                  <Mail className="w-4 h-4 text-amber-400" />
                  <span>Enviar Aviso / Notificação Formal</span>
                </h2>

                {emailSuccess && (
                  <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{emailSuccess}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">NIP / Trigrama</label>
                    <input
                      type="text"
                      value={nipDest}
                      onChange={(e) => setNipDest(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Email Destinatário *</label>
                    <input
                      type="email"
                      required
                      value={emailDest}
                      onChange={(e) => setEmailDest(e.target.value)}
                      placeholder="militar@emfa.gov.pt"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Motivo</label>
                  <input
                    type="text"
                    value={motivoAviso}
                    onChange={(e) => setMotivoAviso(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mensagem</label>
                  <textarea
                    rows={4}
                    value={mensagemAviso}
                    onChange={(e) => setMensagemAviso(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingEmail}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold uppercase flex items-center justify-center space-x-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingEmail ? 'A enviar...' : 'Enviar Aviso ao Militar'}</span>
                </button>
              </form>
            </div>
          )}

          {/* TAB 3: COMBUSTÍVEL & RELATÓRIOS */}
          {tab === 'relatorios' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl glass-card border border-emerald-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Total KM Frota</span>
                  <span className="text-2xl font-black text-white font-mono block">
                    {totalKmFrota.toLocaleString()} KM
                  </span>
                </div>
                <div className="p-4 rounded-xl glass-card border border-blue-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Total Marchas</span>
                  <span className="text-2xl font-black text-white font-mono block">{marchas.length}</span>
                </div>
                <div className="p-4 rounded-xl glass-card border border-amber-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Litros Registados</span>
                  <span className="text-2xl font-black text-white font-mono block">{totalLitros.toFixed(1)} L</span>
                </div>
                <div className="p-4 rounded-xl glass-card border border-purple-500/30">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Despesa Combustível</span>
                  <span className="text-2xl font-black text-white font-mono block">{totalValor.toFixed(2)} €</span>
                </div>
              </div>

              <div className="p-5 rounded-2xl glass-panel border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center space-x-3">
                  <FileText className="w-6 h-6 text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase">Exportação de Relatórios CSV</h3>
                    <p className="text-xs text-slate-400">Descarregue o estado da frota ou o histórico de marchas.</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={exportFrotaCSV}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Frota CSV</span>
                  </button>
                  <button
                    onClick={exportMarchasCSV}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center space-x-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Marchas CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl glass-panel border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-mono uppercase">
                    <tr>
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Viatura</th>
                      <th className="px-4 py-3">Local / Posto</th>
                      <th className="px-4 py-3">Litros / Valor</th>
                      <th className="px-4 py-3">KM</th>
                      <th className="px-4 py-3">Registado Por</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {abastecimentos.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500 font-mono">
                          Sem abastecimentos registados.
                        </td>
                      </tr>
                    ) : (
                      abastecimentos.map((a) => {
                        const v = getViatura(a.viatura_id);
                        return (
                          <tr key={a.id} className="hover:bg-slate-900/40">
                            <td className="px-4 py-3 font-mono text-slate-400">
                              {new Date(a.registado_at).toLocaleString('pt-PT')}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-white">{v?.matricula || '—'}</td>
                            <td className="px-4 py-3 text-slate-200">
                              {a.tipo_abastecimento === 'UNIDADE_MILITAR'
                                ? a.unidade_militar || 'Unidade Militar'
                                : a.posto_comercial_nome || 'Posto Comercial'}
                            </td>
                            <td className="px-4 py-3 font-mono">
                              <span className="text-amber-300 font-bold">{a.litros} L</span>
                              {a.valor_euros ? <span className="text-slate-400"> ({a.valor_euros} €)</span> : null}
                            </td>
                            <td className="px-4 py-3 font-mono text-emerald-400">
                              {a.km_no_abastecimento.toLocaleString()} km
                            </td>
                            <td className="px-4 py-3 text-slate-300">{a.nip_responsavel}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function MovimentosViaturasPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs font-mono text-slate-400">A carregar...</div>}>
      <AdminMovimentosContent />
    </Suspense>
  );
}
