'use client';

import React, { useState } from 'react';
import { BookOpen, Car, Shield, Key, Clock, AlertTriangle, Calendar, Building } from 'lucide-react';

export default function ManualPage() {
  const [tab, setTab] = useState<'condutor' | 'backoffice'>('condutor');

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-2">
      <div className="border-b border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100 uppercase tracking-wider">
              Manual de Utilização &mdash; Frota EQ991 v2
            </h1>
            <p className="text-xs text-slate-400">Guia rápido para condutores e equipa de logística.</p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setTab('condutor')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center space-x-1.5 border ${
              tab === 'condutor'
                ? 'bg-emerald-600 text-white border-emerald-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Condutor</span>
          </button>
          <button
            onClick={() => setTab('backoffice')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center space-x-1.5 border ${
              tab === 'backoffice'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Backoffice Logística</span>
          </button>
        </div>
      </div>

      {tab === 'condutor' ? (
        <div className="space-y-4 text-sm text-slate-300">
          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <Car className="w-4 h-4 text-emerald-400" />
              <span>1. Escolher a Viatura Recomendada</span>
            </h2>
            <p className="text-xs leading-relaxed">
              O ecrã inicial mostra sempre a viatura operacional recomendada em tempo real (menor quilometragem, limpa e sem avarias graves). Se todas estiverem ocupadas, surge uma tabela resumida indicando quem está a usar cada viatura.
            </p>
          </div>

          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <Key className="w-4 h-4 text-amber-400" />
              <span>2. Levantar, Alternar e Devolver (QR Code / NFC)</span>
            </h2>
            <ul className="text-xs space-y-1.5 list-disc list-inside text-slate-300">
              <li>
                <strong>Iniciar Marcha:</strong> Leia o QR Code ou encoste à Tag NFC. Indique o Trigrama/Nome (NIP opcional), destino, se sai da unidade, passageiros e confirme os KM iniciais.
              </li>
              <li>
                <strong>Múltiplas Viaturas:</strong> Se já tiver outra viatura atribuída, surge um aviso com as matrículas em uso e uma caixa de confirmação obrigatória.
              </li>
              <li>
                <strong>Alternar Condutor:</strong> Permite passar a viatura diretamente a outro militar, encerrando a marcha anterior e abrindo a nova (reinicia a contagem de tempo).
              </li>
              <li>
                <strong>Finalizar Marcha:</strong> Preencha KM finais, combustível, checklist e selecione o local de estacionamento e da chave. Antes de concluir, uma janela de confirmação apresenta os locais escolhidos para poder corrigir se necessário.
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-2xl bg-orange-950/40 border border-orange-500/60 space-y-2">
            <h2 className="font-bold text-orange-300 flex items-center space-x-2">
              <Clock className="w-4 h-4 text-orange-400" />
              <span>3. Alerta a Laranja (+12 Horas em Uso)</span>
            </h2>
            <p className="text-xs text-orange-100/90 leading-relaxed">
              Se uma viatura permanecer em uso há mais de <strong>12 horas</strong> sem alterações (troca de condutor ou devolução) e sem uma reserva aprovada que cubra esse período, fica destacada a <strong>laranja</strong> em toda a aplicação para ajudar a detetar marchas esquecidas por encerrar.
            </p>
          </div>

          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>4. Anomalias e Abastecimentos</span>
            </h2>
            <p className="text-xs leading-relaxed">
              Todos os problemas reportados ainda não resolvidos aparecem no topo da página da viatura. Pode reportar novas avarias ou registar abastecimentos diretamente nos botões rápidos da página da viatura.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-slate-300">
          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>1. Frota & Operações</span>
            </h2>
            <p className="text-xs leading-relaxed">
              Painel em tempo real com KPIs, alertas de +12h em uso e empréstimos em atraso. Permite forçar a viatura recomendada, gerir limpeza, libertar viaturas em 1 clique, editar viaturas, configurar locais (parque/chaveiro) e imprimir etiquetas QR/NFC em formato A4.
            </p>
          </div>

          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>2. Reservas</span>
            </h2>
            <p className="text-xs leading-relaxed">
              Validação de pedidos com deteção automática de sobreposição de horários, aprovação com atribuição de viatura e criação de reservas diretas. Reservas aprovadas evitam o alerta a laranja durante o período autorizado.
            </p>
          </div>

          <div className="p-5 rounded-2xl glass-panel border border-slate-800 space-y-2">
            <h2 className="font-bold text-white flex items-center space-x-2">
              <Building className="w-4 h-4 text-amber-400" />
              <span>3. Histórico, Anomalias & Cedências Externas</span>
            </h2>
            <ul className="text-xs space-y-1.5 list-disc list-inside text-slate-300">
              <li>
                <strong>Histórico & Combustível:</strong> Consulta de marchas com filtros, pesquisa do último utilizador com envio de aviso por email, registo de abastecimentos e exportação CSV.
              </li>
              <li>
                <strong>Anomalias:</strong> Controlo de avarias por gravidade (resolução de avarias graves liberta automaticamente viaturas em manutenção).
              </li>
              <li>
                <strong>Cedências & Equipa:</strong> Empréstimos externos com fotos de vistoria e geração de Auto em PDF, gestão de utilizadores da Logística e registo de auditoria.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
