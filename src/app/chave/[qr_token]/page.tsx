'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Car,
  Key,
  Play,
  Square,
  RefreshCcw,
  MapPin,
  Fuel,
  CheckSquare,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  User,
  AlertCircle,
  Wrench,
  Building2,
  Clock,
  ArrowLeft,
  Users
} from 'lucide-react';
import {
  getStoredMilitaryProfile,
  saveMilitaryProfile,
  MilitaryProfile,
  UNIDADES_FORCA_AEREA
} from '@/lib/utils/cookies';
import { supabase, LocalItem } from '@/lib/supabase/client';
import {
  fetchFleetSnapshot,
  fetchActiveLocais,
  subscribeFleetChanges,
  getOtherVehiclesInUseByDriver,
  iniciarMarcha,
  alternarCondutor,
  finalizarMarcha,
  registarAbastecimento,
  getFuelVisualStyle,
  EnrichedViatura
} from '@/lib/fleetService';

export default function ChavePage() {
  const params = useParams();
  const router = useRouter();
  const qrToken = decodeURIComponent((params?.qr_token as string) || '');

  const [viatura, setViatura] = useState<EnrichedViatura | null>(null);
  const [todasViaturas, setTodasViaturas] = useState<EnrichedViatura[]>([]);
  const [locaisChave, setLocaisChave] = useState<LocalItem[]>([]);
  const [locaisViatura, setLocaisViatura] = useState<LocalItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [profile, setProfile] = useState<MilitaryProfile>({
    nip: '',
    nome: '',
    posto: 'TEN',
    email: '',
    trigramaOuCondutor: '',
    destinoFuncao: ''
  });

  // Tabs
  const [activeTab, setActiveTab] = useState<'INICIAR' | 'ALTERNAR' | 'FINALIZAR'>('INICIAR');

  // Form Iniciar / Alternar
  const [kmInicialInput, setKmInicialInput] = useState<number>(0);
  const [isAtribuicaoModo, setIsAtribuicaoModo] = useState<boolean>(false);
  const [condutorQueEntrega, setCondutorQueEntrega] = useState<string>('');
  const [foraDaUnidade, setForaDaUnidade] = useState<boolean>(false);
  const [passageiros, setPassageiros] = useState<string>('');
  const [confirmarMultiplasViaturas, setConfirmarMultiplasViaturas] = useState<boolean>(false);

  // Form Finalizar
  const [kmFinalInput, setKmFinalInput] = useState<number>(0);
  const [nivelCombustivel, setNivelCombustivel] = useState<'RESERVA' | '1/4' | '1/2' | '3/4' | 'CHEIO'>('CHEIO');
  const [abasteceu, setAbasteceu] = useState<boolean>(false);
  const [litros, setLitros] = useState<number>(0);
  const [valorEuros, setValorEuros] = useState<number>(0);
  const [locChaveSelected, setLocChaveSelected] = useState<string>('Chaveiro 991');
  const [locViaturaSelected, setLocViaturaSelected] = useState<string>('Telheiro 991');
  const [customLocChave, setCustomLocChave] = useState<string>('');
  const [customLocViatura, setCustomLocViatura] = useState<string>('');
  const [checkDocs, setCheckDocs] = useState<boolean>(true);
  const [checkCartao, setCheckCartao] = useState<boolean>(true);
  const [checkSeguranca, setCheckSeguranca] = useState<boolean>(true);
  const [necessitaLimpeza, setNecessitaLimpeza] = useState<boolean>(false);

  // Modal Confirmação Finalizar
  const [showConfirmCloseModal, setShowConfirmCloseModal] = useState<boolean>(false);
  const [pendingCloseLocations, setPendingCloseLocations] = useState<{
    finalKeyLoc: string;
    finalVtrLoc: string;
  } | null>(null);

  // Modal Reportar Anomalia
  const [showReportIssueModal, setShowReportIssueModal] = useState<boolean>(false);
  const [tipoAnomalia, setTipoAnomalia] = useState<string>('Luz de Manutenção / Avaria no Painel');
  const [descricaoAnomalia, setDescricaoAnomalia] = useState<string>('');
  const [gravidadeAnomalia, setGravidadeAnomalia] = useState<'LEVE' | 'MODERADA' | 'GRAVE'>('MODERADA');
  const [issueReportedSuccess, setIssueReportedSuccess] = useState<boolean>(false);

  // Modal Abastecimento
  const [showRefuelModal, setShowRefuelModal] = useState<boolean>(false);
  const [tipoAbastecimento, setTipoAbastecimento] = useState<'UNIDADE_MILITAR' | 'POSTO_COMERCIAL'>('UNIDADE_MILITAR');
  const [unidadeMilitar, setUnidadeMilitar] = useState<string>(UNIDADES_FORCA_AEREA[0]);
  const [postoComercialNome, setPostoComercialNome] = useState<string>('');
  const [abastLitros, setAbastLitros] = useState<number>(45);
  const [abastValor, setAbastValor] = useState<number>(0);
  const [abastKm, setAbastKm] = useState<number>(0);
  const [refuelSuccess, setRefuelSuccess] = useState<boolean>(false);

  // Mensagens
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const loadData = useCallback(
    async (isInitial = false) => {
      try {
        const [snapshot, locais] = await Promise.all([fetchFleetSnapshot(), fetchActiveLocais()]);
        setTodasViaturas(snapshot.viaturas);

        if (locais.chaves.length > 0) {
          setLocaisChave(locais.chaves);
          if (isInitial) {
            const defC = locais.chaves.find((c) => c.is_predefinido) || locais.chaves[0];
            if (defC) setLocChaveSelected(defC.nome);
          }
        }
        if (locais.viaturas.length > 0) {
          setLocaisViatura(locais.viaturas);
          if (isInitial) {
            const defV = locais.viaturas.find((v) => v.is_predefinido) || locais.viaturas[0];
            if (defV) setLocViaturaSelected(defV.nome);
          }
        }

        const matched = snapshot.viaturas.find(
          (v) =>
            v.qr_code_token.toLowerCase() === qrToken.toLowerCase() ||
            v.matricula.toLowerCase() === qrToken.toLowerCase() ||
            v.id === qrToken
        );

        if (matched) {
          setViatura(matched);
          if (isInitial) {
            setKmInicialInput(matched.km_atuais);
            setKmFinalInput(matched.km_atuais);
            setAbastKm(matched.km_atuais);
            setNecessitaLimpeza(matched.necessita_limpeza);
            setActiveTab(matched.estadoEfetivo === 'EM_USO' ? 'FINALIZAR' : 'INICIAR');
          }
        } else {
          setViatura(null);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Erro ao carregar dados da viatura.');
      } finally {
        setLoading(false);
      }
    },
    [qrToken]
  );

  useEffect(() => {
    setProfile(getStoredMilitaryProfile());
    if (qrToken) {
      loadData(true);
    }
    const unsub = subscribeFleetChanges(() => loadData(false));
    return () => unsub();
  }, [qrToken, loadData]);

  // Recalcular outras viaturas atribuídas ao mesmo condutor
  const matriculasJaEmUso = viatura
    ? getOtherVehiclesInUseByDriver(todasViaturas, viatura.id, profile.trigramaOuCondutor, profile.nip)
    : [];

  // Resetar checkbox se o condutor mudar
  useEffect(() => {
    setConfirmarMultiplasViaturas(false);
  }, [profile.trigramaOuCondutor, profile.nip]);

  const handleIniciarMarcha = async () => {
    if (!viatura) return;
    if (!profile.trigramaOuCondutor?.trim() || !profile.destinoFuncao?.trim()) {
      setErrorMsg('Preencha o Trigrama / Posto e Nome e o Destino / Função.');
      return;
    }

    if (matriculasJaEmUso.length > 0 && !confirmarMultiplasViaturas) {
      const plural = matriculasJaEmUso.length > 1;
      setErrorMsg(
        `Atenção: Já tem ${plural ? 'as viaturas' : 'a viatura'} ${matriculasJaEmUso.join(', ')} atribuída${
          plural ? 's' : ''
        }. Marque a caixa de confirmação se pretende assumir mais uma.`
      );
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const nipVal = profile.nip?.trim() || 'N/D';
      saveMilitaryProfile({ ...profile, nip: nipVal });

      const passStr = passageiros.trim();
      const prefix = foraDaUnidade ? '[FORA DA UNIDADE]' : '[INTERNO]';
      const rawDest = profile.destinoFuncao.trim();
      const destFormatted = `${prefix} ${rawDest}${passStr ? ` | Passageiros: ${passStr}` : ''}`;

      await iniciarMarcha({
        viaturaId: viatura.id,
        condutor: profile.trigramaOuCondutor.trim(),
        nip: nipVal,
        destino: destFormatted,
        kmInicial: kmInicialInput,
        foraDaUnidade,
        passageiros: passStr
      });

      setPassageiros('');
      setConfirmarMultiplasViaturas(false);
      await loadData(false);
      setActiveTab('FINALIZAR');
      setSuccessMsg(`Marcha iniciada em nome de ${profile.trigramaOuCondutor.trim()}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao iniciar marcha.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAlternarCondutor = async () => {
    if (!viatura) return;
    if (!profile.trigramaOuCondutor?.trim()) {
      setErrorMsg('Indique o Trigrama ou Posto e Nome do novo condutor.');
      return;
    }

    if (matriculasJaEmUso.length > 0 && !confirmarMultiplasViaturas) {
      const plural = matriculasJaEmUso.length > 1;
      setErrorMsg(
        `Atenção: ${profile.trigramaOuCondutor.trim()} já tem ${plural ? 'as viaturas' : 'a viatura'} ${matriculasJaEmUso.join(
          ', '
        )} atribuída${plural ? 's' : ''}. Marque a caixa de confirmação para continuar.`
      );
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const nipVal = profile.nip?.trim() || 'N/D';
      saveMilitaryProfile({ ...profile, nip: nipVal });

      const passStr = passageiros.trim();
      const rawDest = (profile.destinoFuncao || viatura.activeMarcha?.destino_funcao || 'Serviço Geral').trim();
      const prefix = foraDaUnidade ? '[FORA DA UNIDADE]' : '[INTERNO]';
      const hasPrefix = rawDest.includes('[FORA DA UNIDADE]') || rawDest.includes('[INTERNO]');
      const passSuffix = passStr && !rawDest.includes('Passageiros:') ? ` | Passageiros: ${passStr}` : '';
      const destFormatted = hasPrefix ? `${rawDest}${passSuffix}` : `${prefix} ${rawDest}${passSuffix}`;

      await alternarCondutor({
        viaturaId: viatura.id,
        novoCondutor: profile.trigramaOuCondutor.trim(),
        novoNip: nipVal,
        condutorQueEntrega: condutorQueEntrega.trim() || viatura.condutorAtual || undefined,
        destino: destFormatted,
        kmAtual: viatura.km_atuais,
        foraDaUnidade,
        passageiros: passStr
      });

      setCondutorQueEntrega('');
      setPassageiros('');
      setConfirmarMultiplasViaturas(false);
      await loadData(false);
      setActiveTab('FINALIZAR');
      setSuccessMsg(`Condução transferida para ${profile.trigramaOuCondutor.trim()} com sucesso.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao alternar condutor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenFinalizarConfirmation = () => {
    if (!viatura) return;
    if (!profile.trigramaOuCondutor?.trim()) {
      setErrorMsg('Indique o Trigrama ou Posto e Nome de quem entrega a chave.');
      return;
    }

    const minKm = Math.max(viatura.activeMarcha?.km_inicial || 0, viatura.km_atuais || 0);
    if (kmFinalInput < minKm) {
      setErrorMsg(`Os quilómetros finais (${kmFinalInput}) não podem ser inferiores aos iniciais (${minKm}).`);
      return;
    }

    const finalKeyLoc = locChaveSelected === 'Outro...' ? customLocChave.trim() || 'Outro Local' : locChaveSelected;
    const finalVtrLoc = locViaturaSelected === 'Outro...' ? customLocViatura.trim() || 'Outro Local' : locViaturaSelected;

    setErrorMsg('');
    saveMilitaryProfile({ ...profile, nip: profile.nip?.trim() || 'N/D' });
    setPendingCloseLocations({ finalKeyLoc, finalVtrLoc });
    setShowConfirmCloseModal(true);
  };

  const handleConfirmFinalizarMarcha = async () => {
    if (!viatura || !pendingCloseLocations) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const { finalKeyLoc, finalVtrLoc } = pendingCloseLocations;
      const nipVal = profile.nip?.trim() || 'N/D';

      await finalizarMarcha({
        viaturaId: viatura.id,
        condutorFim: profile.trigramaOuCondutor?.trim() || 'Militar',
        nipFim: nipVal,
        kmFinal: kmFinalInput,
        nivelCombustivel,
        litros: abasteceu ? litros : 0,
        valor: abasteceu ? valorEuros : 0,
        localViatura: finalVtrLoc,
        localChave: finalKeyLoc,
        checkDocs,
        checkCartao,
        checkSeguranca,
        necessitaLimpeza
      });

      if (abasteceu && litros > 0) {
        await registarAbastecimento({
          viaturaId: viatura.id,
          registoMarchaId: viatura.activeMarcha?.id || null,
          nipResponsavel: profile.trigramaOuCondutor?.trim() || nipVal,
          tipoAbastecimento: valorEuros > 0 ? 'POSTO_COMERCIAL' : 'UNIDADE_MILITAR',
          unidadeMilitar: valorEuros === 0 ? UNIDADES_FORCA_AEREA[0] : undefined,
          postoComercialNome: valorEuros > 0 ? 'Registado no fecho de marcha' : undefined,
          litros,
          valorEuros,
          kmNoAbastecimento: kmFinalInput
        }).catch(() => {});
      }

      if (nivelCombustivel === 'RESERVA') {
        fetch('/api/emails', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: 'COMBUSTIVEL_CRITICO',
            matricula: viatura.matricula,
            nip: profile.trigramaOuCondutor || nipVal,
            nivelCombustivel
          })
        }).catch(() => {});
      }

      setShowConfirmCloseModal(false);
      router.push('/recomendada');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao finalizar marcha.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viatura || !descricaoAnomalia.trim()) return;
    setSubmitting(true);

    try {
      const fullDesc = `[${tipoAnomalia}] ${descricaoAnomalia.trim()}`;
      const payload: Record<string, any> = {
        viatura_id: viatura.id,
        registo_marcha_id: viatura.activeMarcha?.id || null,
        descricao: fullDesc,
        gravidade: gravidadeAnomalia,
        estado_anomalia: 'PENDENTE',
        reportado_por: profile.trigramaOuCondutor?.trim() || profile.nip?.trim() || 'Militar'
      };

      let { error } = await supabase.from('anomalias').insert([payload]);
      if (error && error.message.includes('reportado_por')) {
        const { reportado_por, ...fallback } = payload;
        const retry = await supabase.from('anomalias').insert([fallback]);
        error = retry.error;
      }
      if (error) throw new Error(error.message);

      if (gravidadeAnomalia === 'GRAVE') {
        await supabase.from('viaturas').update({ estado: 'MANUTENCAO' }).eq('id', viatura.id);
      }

      fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'ALERTA_ANOMALIA',
          matricula: viatura.matricula,
          nip: profile.trigramaOuCondutor || profile.nip || 'N/D',
          gravidade: gravidadeAnomalia,
          descricao: fullDesc
        })
      }).catch(() => {});

      await loadData(false);
      setIssueReportedSuccess(true);
      setTimeout(() => {
        setIssueReportedSuccess(false);
        setShowReportIssueModal(false);
        setDescricaoAnomalia('');
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao reportar anomalia.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viatura || !abastLitros) return;
    setSubmitting(true);

    try {
      await registarAbastecimento({
        viaturaId: viatura.id,
        registoMarchaId: viatura.activeMarcha?.id || null,
        nipResponsavel: profile.trigramaOuCondutor?.trim() || profile.nip?.trim() || 'DESCONHECIDO',
        tipoAbastecimento,
        unidadeMilitar,
        postoComercialNome,
        litros: abastLitros,
        valorEuros: abastValor,
        kmNoAbastecimento: abastKm || viatura.km_atuais
      });

      setRefuelSuccess(true);
      setTimeout(() => {
        setRefuelSuccess(false);
        setShowRefuelModal(false);
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao registar abastecimento.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-xs font-mono text-slate-400">
        A carregar dados da viatura...
      </div>
    );
  }

  if (!viatura) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="text-lg font-bold text-white">Viatura não encontrada</h1>
        <p className="text-xs text-slate-400">
          O código <span className="font-mono text-slate-200">{qrToken}</span> não corresponde a nenhuma viatura ativa.
        </p>
        <Link
          href="/recomendada"
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar à Frota</span>
        </Link>
      </div>
    );
  }

  const isEmUso = viatura.estadoEfetivo === 'EM_USO';
  const isEmprestada = viatura.estadoEfetivo === 'EMPRESTADA_EXTERNO';
  const isManutencao = viatura.estadoEfetivo === 'MANUTENCAO';
  const fuelStyle = getFuelVisualStyle(viatura.ultimoNivelCombustivel);

  return (
    <div className="max-w-xl mx-auto space-y-5 py-2">
      {/* Voltar */}
      <Link
        href="/recomendada"
        className="inline-flex items-center space-x-1.5 text-xs text-slate-400 hover:text-emerald-400 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Voltar à Viatura Recomendada</span>
      </Link>

      {/* Cabeçalho da Viatura */}
      <div
        className={`p-4 rounded-2xl glass-panel border space-y-3 ${
          viatura.isOver12hWarning ? 'border-orange-500/80 bg-orange-950/20' : 'border-slate-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-3">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                viatura.isOver12hWarning
                  ? 'bg-orange-500/20 border-orange-500/50 text-orange-400'
                  : isEmUso
                  ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
                  : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
              }`}
            >
              <Key className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-xl text-white tracking-widest">{viatura.matricula}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                    viatura.isOver12hWarning
                      ? 'bg-orange-500/20 text-orange-300 border-orange-500/60'
                      : viatura.estadoEfetivo === 'DISPONIVEL'
                      ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                      : viatura.estadoEfetivo === 'EM_USO'
                      ? 'bg-blue-950 text-blue-400 border-blue-800'
                      : 'bg-rose-950 text-rose-400 border-rose-800'
                  }`}
                >
                  {viatura.isOver12hWarning
                    ? `+12H EM USO (${viatura.durationInUseLabel})`
                    : viatura.estadoEfetivo}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-300">{viatura.modelo}</p>
            </div>
          </div>

          <div className="text-right font-mono text-xs">
            <span className="text-slate-500 block">ODÓMETRO</span>
            <span className="text-emerald-400 font-bold text-sm">{viatura.km_atuais.toLocaleString()} KM</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-xs">
          <div className="flex items-center space-x-1.5 text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span className="truncate">
              <strong>Local:</strong> {viatura.localizacao_atual_viatura}
            </span>
          </div>
          <div className="flex items-center space-x-1.5 text-slate-300">
            <User className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span className="truncate">
              <strong>{isEmUso ? 'Condutor:' : 'Chave:'}</strong>{' '}
              {isEmUso ? viatura.condutorAtual || 'Em serviço' : viatura.localizacao_atual_chave}
            </span>
          </div>
          <div className="flex items-center space-x-1.5 text-slate-300">
            <Fuel className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span className="text-slate-400">Combustível:</span>
            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${fuelStyle.badgeClasses}`}>
              {fuelStyle.label}
            </span>
          </div>
        </div>

        {/* Botões Rápidos: Anomalia & Abastecimento */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowReportIssueModal(true)}
            className="py-2 px-3 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Reportar Avaria</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAbastKm(viatura.km_atuais);
              setShowRefuelModal(true);
            }}
            className="py-2 px-3 rounded-lg bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/40 text-amber-200 text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors"
          >
            <Fuel className="w-3.5 h-3.5" />
            <span>Registar Combustível</span>
          </button>
        </div>
      </div>

      {/* Alerta +12h a Laranja */}
      {viatura.isOver12hWarning && (
        <div className="p-4 rounded-xl bg-orange-950/60 border-2 border-orange-500/80 text-orange-100 text-xs flex items-start space-x-3">
          <Clock className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-orange-300 uppercase">Viatura em uso há {viatura.durationInUseLabel} sem alterações</p>
            <p className="text-orange-200/90 mt-0.5">
              Não existe reserva aprovada ativa para este período. Se já devolveu a viatura, finalize a marcha abaixo.
            </p>
          </div>
        </div>
      )}

      {/* Avarias / Problemas Ainda Não Resolvidos */}
      {viatura.pendingAnomalias.length > 0 && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/50 space-y-2.5">
          <div className="flex items-center space-x-2 text-rose-300 text-xs font-bold uppercase">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>Problemas Reportados Ainda Não Resolvidos ({viatura.pendingAnomalias.length})</span>
          </div>
          <div className="space-y-2">
            {viatura.pendingAnomalias.map((a) => (
              <div
                key={a.id}
                className="p-2.5 rounded-lg bg-slate-950/70 border border-rose-900/60 text-xs flex items-start justify-between gap-2"
              >
                <div>
                  <p className="text-slate-100 font-medium">{a.descricao}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                    {new Date(a.created_at).toLocaleString('pt-PT')} &bull; Estado: {a.estado_anomalia}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold flex-shrink-0 ${
                    a.gravidade === 'GRAVE'
                      ? 'bg-rose-600 text-white'
                      : a.gravidade === 'MODERADA'
                      ? 'bg-amber-600/30 text-amber-300 border border-amber-500/50'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {a.gravidade}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Aviso de Cedência Externa ou Manutenção */}
      {isEmprestada && viatura.activeLoan && (
        <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/60 text-xs text-rose-200 space-y-1">
          <p className="font-bold text-rose-300 uppercase flex items-center space-x-1.5">
            <Building2 className="w-4 h-4" />
            <span>Viatura Cedida a Entidade Externa</span>
          </p>
          <p>
            <strong>Entidade:</strong> {viatura.activeLoan.entidade_externa} ({viatura.activeLoan.nome_responsavel})
          </p>
          <p>
            <strong>Devolução prevista:</strong>{' '}
            {new Date(viatura.activeLoan.data_fim_prevista).toLocaleString('pt-PT')}
          </p>
        </div>
      )}

      {isManutencao && (
        <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/60 text-xs text-rose-200 flex items-center space-x-2">
          <Wrench className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>Esta viatura encontra-se marcada em MANUTENÇÃO. Contacte a Logística antes de utilizar.</span>
        </div>
      )}

      {/* Info de Marcha Ativa */}
      {isEmUso && viatura.activeMarcha && (
        <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/40 text-xs space-y-1 text-blue-100">
          <div className="flex items-center justify-between">
            <span className="font-bold text-blue-300 uppercase">Marcha Ativa</span>
            <span className="font-mono text-blue-300">
              Início: {new Date(viatura.activeMarcha.data_saida).toLocaleString('pt-PT')}
            </span>
          </div>
          <p>
            <strong>Condutor:</strong> {viatura.condutorAtual || 'N/D'}
          </p>
          {viatura.activeMarcha.destino_funcao && (
            <p>
              <strong>Destino / Missão:</strong> {viatura.activeMarcha.destino_funcao}
            </p>
          )}
          {viatura.activeMarcha.passageiros_trigramas && (
            <p>
              <strong>Passageiros:</strong> {viatura.activeMarcha.passageiros_trigramas}
            </p>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Separadores de Ação */}
      {!isEmprestada && !isManutencao && (
        <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-5">
          <div className="grid grid-cols-2 gap-2">
            {!isEmUso ? (
              <button
                type="button"
                onClick={() => setActiveTab('INICIAR')}
                className="col-span-2 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs uppercase flex items-center justify-center space-x-2"
              >
                <Play className="w-4 h-4" />
                <span>Iniciar Marcha / Levantar Chave</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('FINALIZAR')}
                  className={`py-2.5 rounded-xl font-bold text-xs uppercase flex items-center justify-center space-x-2 transition-colors ${
                    activeTab === 'FINALIZAR'
                      ? 'bg-emerald-600 text-white shadow-lg'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  <Square className="w-4 h-4" />
                  <span>Finalizar Marcha</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ALTERNAR')}
                  className={`py-2.5 rounded-xl font-bold text-xs uppercase flex items-center justify-center space-x-2 transition-colors ${
                    activeTab === 'ALTERNAR'
                      ? 'bg-blue-600 text-white shadow-lg'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  <RefreshCcw className="w-4 h-4" />
                  <span>Alternar Condutor</span>
                </button>
              </>
            )}
          </div>

          {/* TAB: INICIAR MARCHA */}
          {!isEmUso && activeTab === 'INICIAR' && (
            <div className="space-y-4">
              {/* Indicador de Combustível da Última Marcha */}
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-semibold flex items-center space-x-1.5">
                    <Fuel className="w-4 h-4 text-amber-400" />
                    <span>Combustível (última marcha)</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${fuelStyle.badgeClasses}`}>
                    {fuelStyle.label}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-all ${fuelStyle.barClasses}`}
                    style={{ width: `${fuelStyle.percent}%` }}
                  />
                </div>
                {(viatura.ultimoNivelCombustivel === 'RESERVA' || viatura.ultimoNivelCombustivel === '1/4') && (
                  <p className="text-[11px] text-amber-300 font-medium">
                    ⚠️ Nível de combustível baixo reportado na última entrega — verifique antes de sair.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsAtribuicaoModo(false)}
                  className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    !isAtribuicaoModo
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  Em meu nome
                </button>
                <button
                  type="button"
                  onClick={() => setIsAtribuicaoModo(true)}
                  className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    isAtribuicaoModo
                      ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  Atribuir a outro militar
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {isAtribuicaoModo ? 'Trigrama ou Posto e Nome do Condutor Recetor *' : 'Trigrama ou Posto e Nome *'}
                </label>
                <input
                  type="text"
                  value={profile.trigramaOuCondutor || ''}
                  onChange={(e) => setProfile({ ...profile, trigramaOuCondutor: e.target.value })}
                  placeholder="Ex: OLV ou TEN Oliveira"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:border-emerald-500"
                />
              </div>

              {/* Aviso de Múltiplas Viaturas */}
              {matriculasJaEmUso.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/60 space-y-2.5 text-xs">
                  <p className="font-bold text-amber-300">
                    ⚠️ Já tem {matriculasJaEmUso.length > 1 ? 'as viaturas' : 'a viatura'}{' '}
                    <span className="font-mono underline">{matriculasJaEmUso.join(', ')}</span> em uso!
                  </p>
                  <label className="flex items-start space-x-2 text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmarMultiplasViaturas}
                      onChange={(e) => setConfirmarMultiplasViaturas(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-amber-500"
                    />
                    <span>
                      Compreendo que já tenho {matriculasJaEmUso.join(', ')} atribuída
                      {matriculasJaEmUso.length > 1 ? 's' : ''} e pretendo assumir mais esta viatura.
                    </span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">NIP (Opcional)</label>
                  <input
                    type="text"
                    value={profile.nip === 'N/D' ? '' : profile.nip || ''}
                    onChange={(e) => setProfile({ ...profile, nip: e.target.value })}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm font-mono focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Odómetro Inicial (KM) *</label>
                  <input
                    type="number"
                    value={kmInicialInput}
                    onChange={(e) => setKmInicialInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-400 font-mono font-bold text-sm focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Destino / Função *</label>
                <input
                  type="text"
                  value={profile.destinoFuncao || ''}
                  onChange={(e) => setProfile({ ...profile, destinoFuncao: e.target.value })}
                  placeholder="Ex: BA1 Sintra / Serviço Interno"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForaDaUnidade(false)}
                  className={`py-2 rounded-lg text-xs font-semibold border ${
                    !foraDaUnidade
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  Serviço Interno (Unidade)
                </button>
                <button
                  type="button"
                  onClick={() => setForaDaUnidade(true)}
                  className={`py-2 rounded-lg text-xs font-semibold border ${
                    foraDaUnidade
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  Fora da Unidade
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1 flex items-center space-x-1">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>Passageiros (Trigramas ou Nomes - Opcional)</span>
                </label>
                <input
                  type="text"
                  value={passageiros}
                  onChange={(e) => setPassageiros(e.target.value)}
                  placeholder="Ex: SIL, FER, 1SAR Costa"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:border-emerald-500"
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleIniciarMarcha}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm uppercase tracking-wider shadow-lg transition-all"
              >
                {submitting
                  ? 'A registar...'
                  : isAtribuicaoModo
                  ? 'Confirmar Atribuição & Iniciar Marcha'
                  : 'Iniciar Marcha nesta Viatura'}
              </button>
            </div>
          )}

          {/* TAB: ALTERNAR CONDUTOR */}
          {isEmUso && activeTab === 'ALTERNAR' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Militar que Entrega (Opcional &mdash; atual: {viatura.condutorAtual || 'N/D'})
                </label>
                <input
                  type="text"
                  value={condutorQueEntrega}
                  onChange={(e) => setCondutorQueEntrega(e.target.value)}
                  placeholder={viatura.condutorAtual || 'Deixe em branco para manter o atual'}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-sm focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Novo Condutor (Trigrama ou Posto e Nome) *</label>
                <input
                  type="text"
                  value={profile.trigramaOuCondutor || ''}
                  onChange={(e) => setProfile({ ...profile, trigramaOuCondutor: e.target.value })}
                  placeholder="Ex: SIL ou 1SAR Silva"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:border-blue-500"
                />
              </div>

              {matriculasJaEmUso.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/60 space-y-2.5 text-xs">
                  <p className="font-bold text-amber-300">
                    ⚠️ {profile.trigramaOuCondutor} já tem {matriculasJaEmUso.length > 1 ? 'as viaturas' : 'a viatura'}{' '}
                    <span className="font-mono underline">{matriculasJaEmUso.join(', ')}</span> atribuída
                    {matriculasJaEmUso.length > 1 ? 's' : ''}!
                  </p>
                  <label className="flex items-start space-x-2 text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmarMultiplasViaturas}
                      onChange={(e) => setConfirmarMultiplasViaturas(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-amber-500"
                    />
                    <span>Confirmo que o militar pretende assumir mais esta viatura.</span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">NIP Novo Condutor (Opcional)</label>
                  <input
                    type="text"
                    value={profile.nip === 'N/D' ? '' : profile.nip || ''}
                    onChange={(e) => setProfile({ ...profile, nip: e.target.value })}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Novo Destino / Função</label>
                  <input
                    type="text"
                    value={profile.destinoFuncao || ''}
                    onChange={(e) => setProfile({ ...profile, destinoFuncao: e.target.value })}
                    placeholder="Ex: Continuação de serviço"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Passageiros (Opcional)</label>
                <input
                  type="text"
                  value={passageiros}
                  onChange={(e) => setPassageiros(e.target.value)}
                  placeholder="Ex: FER, OLV"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleAlternarCondutor}
                className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-sm uppercase tracking-wider shadow-lg transition-all"
              >
                {submitting ? 'A transferir...' : 'Confirmar Troca de Condutor'}
              </button>
            </div>
          )}

          {/* TAB: FINALIZAR MARCHA */}
          {isEmUso && activeTab === 'FINALIZAR' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Quem Entrega (Trigrama / Nome) *</label>
                  <input
                    type="text"
                    value={profile.trigramaOuCondutor || ''}
                    onChange={(e) => setProfile({ ...profile, trigramaOuCondutor: e.target.value })}
                    placeholder="Ex: OLV"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Quilómetros Finais *</label>
                  <input
                    type="number"
                    value={kmFinalInput}
                    onChange={(e) => setKmFinalInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-400 font-mono font-bold text-sm"
                  />
                </div>
              </div>

              {/* Combustível */}
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Nível de Combustível</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['RESERVA', '1/4', '1/2', '3/4', 'CHEIO'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setNivelCombustivel(lvl)}
                      className={`py-2 rounded-lg text-[11px] font-mono font-bold border transition-all ${
                        nivelCombustivel === lvl
                          ? lvl === 'RESERVA'
                            ? 'bg-rose-600 text-white border-rose-400'
                            : 'bg-emerald-600 text-white border-emerald-400'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={abasteceu}
                  onChange={(e) => setAbasteceu(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span>Efetuei abastecimento durante esta marcha</span>
              </label>

              {abasteceu && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Litros</label>
                    <input
                      type="number"
                      step="0.1"
                      value={litros}
                      onChange={(e) => setLitros(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Valor (€) (0 se base)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={valorEuros}
                      onChange={(e) => setValorEuros(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Localização da Viatura e da Chave */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Local de Estacionamento *</label>
                  <select
                    value={locViaturaSelected}
                    onChange={(e) => setLocViaturaSelected(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  >
                    {locaisViatura.map((l) => (
                      <option key={l.id} value={l.nome}>
                        {l.nome}
                      </option>
                    ))}
                    {locaisViatura.length === 0 && <option value="Telheiro 991">Telheiro 991</option>}
                    <option value="Outro...">Outro...</option>
                  </select>
                  {locViaturaSelected === 'Outro...' && (
                    <input
                      type="text"
                      value={customLocViatura}
                      onChange={(e) => setCustomLocViatura(e.target.value)}
                      placeholder="Indique o local da viatura"
                      className="mt-2 w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Local onde ficou a Chave *</label>
                  <select
                    value={locChaveSelected}
                    onChange={(e) => setLocChaveSelected(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"
                  >
                    {locaisChave.map((l) => (
                      <option key={l.id} value={l.nome}>
                        {l.nome}
                      </option>
                    ))}
                    {locaisChave.length === 0 && <option value="Chaveiro 991">Chaveiro 991</option>}
                    <option value="Outro...">Outro...</option>
                  </select>
                  {locChaveSelected === 'Outro...' && (
                    <input
                      type="text"
                      value={customLocChave}
                      onChange={(e) => setCustomLocChave(e.target.value)}
                      placeholder="Indique onde ficou a chave"
                      className="mt-2 w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Checklist */}
              <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2 text-xs">
                <p className="font-bold text-slate-300 flex items-center space-x-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Verificação de Entrega</span>
                </p>
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={checkDocs} onChange={(e) => setCheckDocs(e.target.checked)} className="accent-emerald-500" />
                  <span>Documentos da viatura no interior</span>
                </label>
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={checkCartao} onChange={(e) => setCheckCartao(e.target.checked)} className="accent-emerald-500" />
                  <span>Cartão de combustível no interior / chaveiro</span>
                </label>
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={checkSeguranca} onChange={(e) => setCheckSeguranca(e.target.checked)} className="accent-emerald-500" />
                  <span>Equipamento de segurança (colete, triângulo) completo</span>
                </label>
                <label className="flex items-center space-x-2 text-amber-300 cursor-pointer pt-1 border-t border-slate-800">
                  <input
                    type="checkbox"
                    checked={necessitaLimpeza}
                    onChange={(e) => setNecessitaLimpeza(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Assinalar que a viatura necessita de limpeza</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleOpenFinalizarConfirmation}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm uppercase tracking-wider shadow-lg transition-all"
              >
                Concluir Devolução & Encerrar Marcha
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE FECHO (LOCAL DA VIATURA E CHAVE) */}
      {showConfirmCloseModal && pendingCloseLocations && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border-2 border-emerald-500/60 shadow-2xl space-y-5">
            <div className="text-center space-y-1">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h2 className="text-lg font-black text-white uppercase">Confirmar Locais de Entrega</h2>
              <p className="text-xs text-slate-400">
                Verifique se o local da viatura e da chave estão corretos antes de concluir.
              </p>
            </div>

            <div className="space-y-3 bg-slate-950/80 p-4 rounded-xl border border-slate-800 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 flex items-center space-x-1.5">
                  <Car className="w-4 h-4 text-emerald-400" />
                  <span>Local da Viatura:</span>
                </span>
                <span className="font-bold text-white">{pendingCloseLocations.finalVtrLoc}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <span className="text-xs text-slate-400 flex items-center space-x-1.5">
                  <Key className="w-4 h-4 text-amber-400" />
                  <span>Local da Chave:</span>
                </span>
                <span className="font-bold text-amber-300">{pendingCloseLocations.finalKeyLoc}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-400">Odómetro Final:</span>
                <span className="font-mono font-bold text-emerald-400">{kmFinalInput.toLocaleString()} KM</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmCloseModal(false)}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase transition-colors"
              >
                Voltar e Corrigir
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmFinalizarMarcha}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs uppercase shadow-lg transition-colors"
              >
                {submitting ? 'A concluir...' : 'Concluir Marcha'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL REPORTAR ANOMALIA */}
      {showReportIssueModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReportIssue}
            className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-rose-500/50 space-y-4"
          >
            <h2 className="text-base font-bold text-rose-300 uppercase flex items-center space-x-2">
              <Wrench className="w-5 h-5" />
              <span>Reportar Avaria &mdash; {viatura.matricula}</span>
            </h2>

            {issueReportedSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-950 text-emerald-300 text-xs font-bold text-center">
                Anomalia registada com sucesso!
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tipo de Problema</label>
                  <select
                    value={tipoAnomalia}
                    onChange={(e) => setTipoAnomalia(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                  >
                    <option>Luz de Manutenção / Avaria no Painel</option>
                    <option>Pneu / Pressão / Furo</option>
                    <option>Travões / Direção / Suspensão</option>
                    <option>Iluminação / Lâmpada Fundida</option>
                    <option>Dano na Carroçaria / Vidro</option>
                    <option>Outro Problema</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Gravidade</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['LEVE', 'MODERADA', 'GRAVE'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGravidadeAnomalia(g)}
                        className={`py-2 rounded-lg text-xs font-bold border ${
                          gravidadeAnomalia === g
                            ? g === 'GRAVE'
                              ? 'bg-rose-600 text-white border-rose-400'
                              : g === 'MODERADA'
                              ? 'bg-amber-600 text-white border-amber-400'
                              : 'bg-slate-700 text-white border-slate-500'
                            : 'bg-slate-950 text-slate-400 border-slate-800'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  {gravidadeAnomalia === 'GRAVE' && (
                    <p className="text-[11px] text-rose-400 mt-1">
                      Gravidade GRAVE coloca automaticamente a viatura em estado de MANUTENÇÃO.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Descrição *</label>
                  <textarea
                    required
                    rows={3}
                    value={descricaoAnomalia}
                    onChange={(e) => setDescricaoAnomalia(e.target.value)}
                    placeholder="Descreva o problema detetado..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReportIssueModal(false)}
                    className="py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                  >
                    {submitting ? 'A guardar...' : 'Submeter Avaria'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* MODAL ABASTECIMENTO */}
      {showRefuelModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRefuel}
            className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-amber-500/50 space-y-4"
          >
            <h2 className="text-base font-bold text-amber-300 uppercase flex items-center space-x-2">
              <Fuel className="w-5 h-5" />
              <span>Registar Abastecimento &mdash; {viatura.matricula}</span>
            </h2>

            {refuelSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-950 text-emerald-300 text-xs font-bold text-center">
                Abastecimento registado com sucesso!
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTipoAbastecimento('UNIDADE_MILITAR')}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      tipoAbastecimento === 'UNIDADE_MILITAR'
                        ? 'bg-emerald-600 text-white border-emerald-400'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    Unidade Militar
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoAbastecimento('POSTO_COMERCIAL')}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      tipoAbastecimento === 'POSTO_COMERCIAL'
                        ? 'bg-amber-600 text-white border-amber-400'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    Posto Comercial
                  </button>
                </div>

                {tipoAbastecimento === 'UNIDADE_MILITAR' ? (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Unidade</label>
                    <select
                      value={unidadeMilitar}
                      onChange={(e) => setUnidadeMilitar(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                    >
                      {UNIDADES_FORCA_AEREA.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Nome / Localidade do Posto</label>
                    <input
                      type="text"
                      value={postoComercialNome}
                      onChange={(e) => setPostoComercialNome(e.target.value)}
                      placeholder="Ex: Galp A1 Carregado"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Litros *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={abastLitros}
                      onChange={(e) => setAbastLitros(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Valor (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={abastValor}
                      onChange={(e) => setAbastValor(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">KM Atuais</label>
                    <input
                      type="number"
                      value={abastKm}
                      onChange={(e) => setAbastKm(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-emerald-400 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRefuelModal(false)}
                    className="py-2.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
                  >
                    {submitting ? 'A guardar...' : 'Guardar Abastecimento'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
