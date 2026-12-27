'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Car,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  Wrench,
  Sparkle,
  ArrowRight,
  Truck,
  Wifi,
  Building,
  Clock,
  AlertTriangle,
  Key,
  MapPin,
  RefreshCw,
  Calendar
} from 'lucide-react';
import {
  fetchFleetSnapshot,
  subscribeFleetChanges,
  EnrichedViatura
} from '@/lib/fleetService';
import { NfcScanner } from '@/components/NfcScanner';

export default function RecomendadaPage() {
  const [viaturas, setViaturas] = useState<EnrichedViatura[]>([]);
  const [recomendada, setRecomendada] = useState<EnrichedViatura | null>(null);
  const [selectedViaturaId, setSelectedViaturaId] = useState<string | null>(null);
  const [showNfcScanner, setShowNfcScanner] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const loadFleet = useCallback(async () => {
    try {
      const snapshot = await fetchFleetSnapshot();
      setViaturas(snapshot.viaturas);
      setRecomendada(snapshot.recomendada);
      setSelectedViaturaId((prev) => {
        if (prev && snapshot.viaturas.some((v) => v.id === prev)) return prev;
        return snapshot.recomendada?.id || snapshot.viaturas[0]?.id || null;
      });
      setErrorMsg('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao sincronizar frota com o Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFleet();
    const unsub = subscribeFleetChanges(() => {
      loadFleet();
    });
    // Atualiza contadores de horas em uso a cada 60s
    const interval = setInterval(loadFleet, 60000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadFleet]);

  const activeViatura =
    viaturas.find((v) => v.id === selectedViaturaId) || recomendada || viaturas[0] || null;

  const todasOcupadas = viaturas.length > 0 && viaturas.every((v) => v.estadoEfetivo !== 'DISPONIVEL');
  const viaturasAlerta12h = viaturas.filter((v) => v.isOver12hWarning);

  const getStatusBadge = (v: EnrichedViatura) => {
    if (v.isOver12hWarning) {
      return {
        label: `+12H EM USO (${v.durationInUseLabel})`,
        classes: 'bg-orange-500/20 text-orange-300 border-orange-500/60'
      };
    }
    switch (v.estadoEfetivo) {
      case 'DISPONIVEL':
        return { label: 'DISPONÍVEL', classes: 'bg-emerald-950 text-emerald-300 border-emerald-700' };
      case 'EM_USO':
        return {
          label: v.durationInUseLabel ? `EM USO (${v.durationInUseLabel})` : 'EM USO',
          classes: 'bg-blue-950 text-blue-300 border-blue-700'
        };
      case 'RESERVADA':
        return { label: 'RESERVADA', classes: 'bg-amber-950 text-amber-300 border-amber-700' };
      case 'EMPRESTADA_EXTERNO':
        return {
          label: v.isLoanOverdue ? 'CEDIDA (EM ATRASO)' : 'CEDIDA EXTERNO',
          classes: 'bg-rose-950 text-rose-300 border-rose-700'
        };
      case 'MANUTENCAO':
        return { label: 'MANUTENÇÃO', classes: 'bg-rose-950 text-rose-300 border-rose-700' };
      default:
        return { label: v.estadoEfetivo, classes: 'bg-slate-800 text-slate-300 border-slate-700' };
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>FROTA EM TEMPO REAL</span>
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-100 uppercase tracking-wider mt-1">
            Viatura Recomendada
          </h1>
          <p className="text-xs text-slate-400">
            Esquadra 991 &mdash; Escolha a viatura recomendada ou toque em qualquer viatura para levantar/entregar.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={loadFleet}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition-colors"
            title="Atualizar estado"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowNfcScanner(!showNfcScanner)}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-400 flex items-center space-x-2 transition-colors"
          >
            <Wifi className="w-4 h-4" />
            <span>{showNfcScanner ? 'Ocultar Leitor NFC' : 'Ler Tag NFC'}</span>
          </button>
        </div>
      </div>

      {showNfcScanner && (
        <div>
          <NfcScanner />
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-mono">
          {errorMsg}
        </div>
      )}

      {/* Alerta global para viaturas em uso há +12h sem alterações nem reserva */}
      {viaturasAlerta12h.length > 0 && (
        <div className="p-4 rounded-xl bg-orange-950/60 border-2 border-orange-500/70 space-y-2">
          <div className="flex items-center space-x-2 text-orange-300 font-bold text-sm">
            <Clock className="w-5 h-5 text-orange-400 flex-shrink-0" />
            <span>
              Atenção: {viaturasAlerta12h.length}{' '}
              {viaturasAlerta12h.length === 1 ? 'viatura em uso' : 'viaturas em uso'} há mais de 12 horas sem
              alterações nem reserva
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {viaturasAlerta12h.map((v) => (
              <Link
                key={v.id}
                href={`/chave/${v.qr_code_token}`}
                className="px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-xs font-mono text-orange-100 flex items-center space-x-2 transition-colors"
              >
                <span className="font-black">{v.matricula}</span>
                <span>&bull;</span>
                <span>{v.condutorAtual || 'Sem condutor'}</span>
                <span>&bull;</span>
                <span className="text-orange-300 font-bold">{v.durationInUseLabel}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs font-mono text-slate-400">
          A carregar frota do Supabase...
        </div>
      ) : viaturas.length === 0 ? (
        <div className="p-8 rounded-2xl glass-panel border border-slate-800 text-center space-y-2">
          <Car className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">Nenhuma viatura encontrada na base de dados.</p>
          <p className="text-xs text-slate-500">Adicione viaturas no Backoffice da Logística.</p>
        </div>
      ) : (
        <>
          {/* Cenário: Todas as viaturas ocupadas / indisponíveis */}
          {todasOcupadas ? (
            <div className="p-6 rounded-2xl glass-panel border-2 border-amber-500/50 bg-amber-950/20 space-y-4">
              <div className="flex items-start space-x-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 flex-shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-amber-300 uppercase tracking-wide">
                    Todas as viaturas encontram-se em uso ou indisponíveis
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Consulte abaixo quem está a utilizar cada viatura ou clique numa matrícula para alternar condutor / finalizar marcha.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-mono uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Viatura</th>
                      <th className="px-4 py-2.5">Estado</th>
                      <th className="px-4 py-2.5">Condutor / Entidade</th>
                      <th className="px-4 py-2.5">Tempo / Info</th>
                      <th className="px-4 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {viaturas.map((v) => {
                      const badge = getStatusBadge(v);
                      const responsavel =
                        v.estadoEfetivo === 'EMPRESTADA_EXTERNO'
                          ? v.activeLoan?.entidade_externa || 'Entidade Externa'
                          : v.condutorAtual || v.activeReservation?.nome_utilizador || 'N/D';
                      return (
                        <tr
                          key={v.id}
                          className={
                            v.isOver12hWarning
                              ? 'bg-orange-950/40 hover:bg-orange-950/60'
                              : 'hover:bg-slate-900/50'
                          }
                        >
                          <td className="px-4 py-3 font-mono font-bold text-white">
                            {v.matricula}
                            <span className="block text-[10px] font-normal text-slate-400">{v.modelo}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${badge.classes}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-200">{responsavel}</td>
                          <td className="px-4 py-3 font-mono text-slate-400">
                            {v.estadoEfetivo === 'EM_USO' && v.durationInUseLabel
                              ? `Há ${v.durationInUseLabel}`
                              : v.localizacao_atual_viatura}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/chave/${v.qr_code_token}`}
                              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-100 font-bold transition-colors"
                            >
                              <span>Abrir</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Cartão em destaque da Viatura Selecionada / Recomendada */
            activeViatura && (
              <div
                className={`p-6 rounded-2xl glass-panel border-2 transition-all space-y-5 ${
                  activeViatura.isOver12hWarning
                    ? 'border-orange-500/80 bg-orange-950/20'
                    : activeViatura.estadoEfetivo === 'DISPONIVEL'
                    ? 'border-emerald-500/50'
                    : 'border-slate-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center space-x-4">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
                        activeViatura.isOver12hWarning
                          ? 'bg-orange-500/20 border-orange-500/50 text-orange-400'
                          : activeViatura.estadoEfetivo === 'DISPONIVEL'
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                          : 'bg-blue-500/20 border-blue-500/40 text-blue-400'
                      }`}
                    >
                      <Car className="w-8 h-8" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-3xl text-white tracking-widest">
                          {activeViatura.matricula}
                        </span>
                        {recomendada?.id === activeViatura.id && activeViatura.estadoEfetivo === 'DISPONIVEL' && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-slate-950 uppercase">
                            Recomendada
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                            getStatusBadge(activeViatura).classes
                          }`}
                        >
                          {getStatusBadge(activeViatura).label}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300 font-medium mt-0.5">
                        {activeViatura.modelo} &bull; {activeViatura.num_lugares} lugares
                        {activeViatura.tem_gancho_reboque ? ' • Com Gancho de Reboque' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right font-mono">
                    <span className="text-[10px] text-slate-500 block uppercase">Odómetro Atual</span>
                    <span className="text-xl font-black text-emerald-400">
                      {activeViatura.km_atuais.toLocaleString()} KM
                    </span>
                  </div>
                </div>

                {/* Info Boxes */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center space-x-2.5">
                    <MapPin className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase block font-mono">Viatura</span>
                      <span className="font-semibold text-slate-100">
                        {activeViatura.estadoEfetivo === 'EM_USO'
                          ? activeViatura.activeMarcha?.destino_funcao || 'Em Serviço'
                          : activeViatura.localizacao_atual_viatura}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center space-x-2.5">
                    <Key className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase block font-mono">
                        {activeViatura.estadoEfetivo === 'EM_USO' ? 'Condutor / Chave' : 'Local da Chave'}
                      </span>
                      <span className="font-semibold text-slate-100">
                        {activeViatura.estadoEfetivo === 'EM_USO'
                          ? activeViatura.condutorAtual || 'Em Serviço'
                          : activeViatura.localizacao_atual_chave}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center space-x-2.5">
                    <ShieldAlert
                      className={`w-4 h-4 flex-shrink-0 ${
                        activeViatura.pendingAnomalias.length > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    />
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase block font-mono">Estado Técnico</span>
                      <span className="font-semibold text-slate-100">
                        {activeViatura.pendingAnomalias.length > 0
                          ? `${activeViatura.pendingAnomalias.length} anomalia(s) pendente(s)`
                          : activeViatura.necessita_limpeza
                          ? 'Necessita limpeza'
                          : 'Operacional sem avisos'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Alerta de reserva próxima ou ativa */}
                {(activeViatura.activeReservation || activeViatura.upcomingReservation) && (
                  <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-500/30 text-xs text-blue-200 flex items-center space-x-2">
                    <Calendar className="w-4 h-4 text-blue-400 flex-shrink-0" />
                    <span>
                      {activeViatura.activeReservation
                        ? `Reserva ativa até ${new Date(activeViatura.activeReservation.data_fim).toLocaleString('pt-PT')} (${activeViatura.activeReservation.posto} ${activeViatura.activeReservation.nome_utilizador} - ${activeViatura.activeReservation.destino})`
                        : `Próxima reserva: ${new Date(activeViatura.upcomingReservation!.data_inicio).toLocaleString('pt-PT')} (${activeViatura.upcomingReservation!.posto} ${activeViatura.upcomingReservation!.nome_utilizador})`}
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/chave/${activeViatura.qr_code_token}`}
                    className={`flex-1 py-3.5 px-6 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center space-x-2 transition-all shadow-lg ${
                      activeViatura.isOver12hWarning
                        ? 'bg-orange-600 hover:bg-orange-500 text-white'
                        : activeViatura.estadoEfetivo === 'DISPONIVEL'
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    <span>
                      {activeViatura.estadoEfetivo === 'DISPONIVEL'
                        ? `Levantar Viatura ${activeViatura.matricula}`
                        : `Gerir / Entregar ${activeViatura.matricula}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            )
          )}

          {/* Grelha Completa da Frota */}
          <div className="space-y-3">
            <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
              Toda a Frota da Esquadra ({viaturas.length})
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {viaturas.map((v) => {
                const badge = getStatusBadge(v);
                const isSelected = activeViatura?.id === v.id;
                const isRec = recomendada?.id === v.id && v.estadoEfetivo === 'DISPONIVEL';

                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedViaturaId(v.id)}
                    className={`p-4 rounded-2xl cursor-pointer transition-all border space-y-3 ${
                      v.isOver12hWarning
                        ? 'bg-orange-950/40 border-orange-500/80 ring-1 ring-orange-500/40'
                        : isSelected
                        ? 'glass-card border-emerald-500/60 ring-1 ring-emerald-500/30'
                        : 'glass-card border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-mono font-black text-lg text-white">{v.matricula}</span>
                          {isRec && <Sparkle className="w-4 h-4 text-emerald-400" />}
                        </div>
                        <p className="text-xs text-slate-400">{v.modelo}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${badge.classes}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="text-xs space-y-1 text-slate-300 font-mono">
                      <div className="flex justify-between">
                        <span className="text-slate-500">KM:</span>
                        <span className="font-bold text-slate-200">{v.km_atuais.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">
                          {v.estadoEfetivo === 'EM_USO' ? 'Condutor:' : 'Chave:'}
                        </span>
                        <span className="font-semibold text-right truncate max-w-[60%]">
                          {v.estadoEfetivo === 'EM_USO'
                            ? v.condutorAtual || 'Em serviço'
                            : v.estadoEfetivo === 'EMPRESTADA_EXTERNO'
                            ? v.activeLoan?.entidade_externa || 'Externo'
                            : v.localizacao_atual_chave}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Local:</span>
                        <span className="truncate max-w-[60%] text-right">{v.localizacao_atual_viatura}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      <div className="flex items-center space-x-2 text-[10px]">
                        {v.tem_gancho_reboque && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 flex items-center space-x-1">
                            <Truck className="w-3 h-3" />
                            <span>Reboque</span>
                          </span>
                        )}
                        {v.necessita_limpeza && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/60">
                            Limpeza
                          </span>
                        )}
                        {v.pendingAnomalias.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700/60 flex items-center space-x-1">
                            <Wrench className="w-3 h-3" />
                            <span>{v.pendingAnomalias.length}</span>
                          </span>
                        )}
                        {v.estadoEfetivo === 'EMPRESTADA_EXTERNO' && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 flex items-center space-x-1">
                            <Building className="w-3 h-3" />
                            <span>Externa</span>
                          </span>
                        )}
                        {v.estadoEfetivo === 'DISPONIVEL' && !v.necessita_limpeza && v.pendingAnomalias.length === 0 && (
                          <span className="text-emerald-400 flex items-center space-x-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Pronta</span>
                          </span>
                        )}
                      </div>

                      <Link
                        href={`/chave/${v.qr_code_token}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center space-x-1"
                      >
                        <span>Abrir</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
