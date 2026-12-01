import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Filter,
  RefreshCw,
  ShieldAlert,
  Calendar,
  XCircle,
  FileText,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ObservabilityService,
  type SystemOperationalAlert,
  type AlertSubsystem,
  type AlertSeverity
} from '../../services/observability/observabilityService';

interface OperationalAlertsPanelProps {
  tenantId: string;
  userId: string;
}

export const OperationalAlertsPanel: React.FC<OperationalAlertsPanelProps> = ({
  tenantId,
  userId
}) => {
  const [alerts, setAlerts] = useState<SystemOperationalAlert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [subsystemFilter, setSubsystemFilter] = useState<AlertSubsystem | 'ALL'>('ALL');
  const [resolvedFilter, setResolvedFilter] = useState<boolean>(false);
  const [selectedAlert, setSelectedAlert] = useState<SystemOperationalAlert | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [summary, setSummary] = useState<{
    totalUnresolved: number;
    bySubsystem: Record<AlertSubsystem, number>;
    criticalCount: number;
  }>({
    totalUnresolved: 0,
    bySubsystem: {
      PAYROLL: 0,
      TIME_TRACKING: 0,
      SECURITY: 0,
      DOCUMENT_SIGNING: 0,
      GENERAL: 0
    },
    criticalCount: 0
  });

  const loadAlerts = useCallback(async () => {
    if (!tenantId || tenantId === 'unknown') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const options: {
        subsystem?: AlertSubsystem;
        resolved?: boolean;
        limit?: number;
        throwOnError?: boolean;
      } = {
        resolved: resolvedFilter,
        limit: 50,
        throwOnError: true
      };
      if (subsystemFilter !== 'ALL') {
        options.subsystem = subsystemFilter;
      }

      const [alertsData, summaryData] = await Promise.all([
        ObservabilityService.listAlerts(tenantId, options),
        ObservabilityService.getAlertsSummary(tenantId)
      ]);

      setAlerts(alertsData);
      setSummary(summaryData);
    } catch (err: any) {
      console.error('Erro ao carregar alertas operacionais:', err);
      setErrorMsg(err?.message || 'Não foi possível carregar os alertas operacionais.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, subsystemFilter, resolvedFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleResolveAlert = async () => {
    if (!selectedAlert || !resolutionNotes.trim()) return;
    setIsResolving(true);
    try {
      const ok = await ObservabilityService.resolveAlert(
        selectedAlert.id,
        userId,
        resolutionNotes.trim()
      );
      if (ok) {
        toast.success('Alerta operacional marcado como resolvido.');
        setSelectedAlert(null);
        setResolutionNotes('');
        await loadAlerts();
      } else {
        toast.error('Não foi possível resolver o alerta operacional.');
      }
    } catch (err) {
      console.error('Falha ao resolver alerta:', err);
      toast.error('Erro inesperado ao resolver o alerta.');
    } finally {
      setIsResolving(false);
    }
  };

  const getSeverityBadge = (severity: AlertSeverity) => {
    switch (severity) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <ShieldAlert className="w-3 h-3 text-rose-600" />
            Crítico
          </span>
        );
      case 'ERROR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <XCircle className="w-3 h-3 text-amber-600" />
            Erro
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-yellow-50 text-yellow-800 border border-yellow-200">
            <AlertTriangle className="w-3 h-3 text-yellow-600" />
            Aviso
          </span>
        );
      case 'INFO':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            Informação
          </span>
        );
    }
  };

  const getSubsystemLabel = (subsystem: AlertSubsystem) => {
    switch (subsystem) {
      case 'PAYROLL':
        return 'Folha de Pagamento';
      case 'TIME_TRACKING':
        return 'Ponto Eletrônico';
      case 'SECURITY':
        return 'Segurança & LGPD';
      case 'DOCUMENT_SIGNING':
        return 'Assinaturas Digitais';
      case 'GENERAL':
      default:
        return 'Geral';
    }
  };

  return (
    <div className="space-y-6">
      {/* Resumo Executivo Superior (KPIs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Alertas Pendentes
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {summary.totalUnresolved}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center text-primary-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
              Incidentes Críticos
            </p>
            <p className="text-2xl font-bold text-rose-600 mt-1">
              {summary.criticalCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Falhas de Folha
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {summary.bySubsystem.PAYROLL}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Falhas de Ponto (REP/AFD)
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {summary.bySubsystem.TIME_TRACKING}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Ações */}
      <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm text-slate-600 font-medium">
            <Filter className="w-4 h-4 text-slate-400" />
            <span>Filtros:</span>
          </div>

          <select
            value={subsystemFilter}
            onChange={(e) => setSubsystemFilter(e.target.value as AlertSubsystem | 'ALL')}
            className="text-xs bg-white border border-slate-300 rounded-md px-3 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
          >
            <option value="ALL">Todos os Subsistemas</option>
            <option value="PAYROLL">Folha de Pagamento</option>
            <option value="TIME_TRACKING">Ponto Eletrônico</option>
            <option value="SECURITY">Segurança & LGPD</option>
            <option value="DOCUMENT_SIGNING">Assinaturas</option>
          </select>

          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setResolvedFilter(false)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                !resolvedFilter
                  ? 'bg-primary-50 text-primary-700 border border-primary-100 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Pendentes ({summary.totalUnresolved})
            </button>
            <button
              type="button"
              onClick={() => setResolvedFilter(true)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                resolvedFilter
                  ? 'bg-primary-50 text-primary-700 border border-primary-100 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Resolvidos
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadAlerts()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-md shadow-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Lista de Alertas */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary-600 mb-2" />
            Carregando incidentes operacionais...
          </div>
        ) : errorMsg ? (
          <div className="p-10 text-center">
            <XCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
            <h4 className="text-base font-semibold text-slate-900">
              Erro ao consultar alertas operacionais
            </h4>
            <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => loadAlerts()}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md shadow-sm transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
          </div>
        ) : alerts.length === 0 ? (
          <div className="p-12 text-center bg-slate-50/40">
            <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
            <h4 className="text-base font-semibold text-slate-900">
              Nenhum alerta {resolvedFilter ? 'resolvido' : 'pendente'}
            </h4>
            <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
              {resolvedFilter
                ? 'Histórico de alertas resolvidos limpo ou sem registros recentes.'
                : 'Excelente! Todos os motores de folha e ponto estão operando sem falhas impeditivas.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="p-4 hover:bg-slate-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {getSeverityBadge(alert.severity)}
                    <span className="text-xs font-medium text-slate-500">
                      • {getSubsystemLabel(alert.subsystem)}
                    </span>
                    {alert.error_code && (
                      <span className="text-xs font-mono bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 rounded">
                        {alert.error_code}
                      </span>
                    )}
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(alert.created_at).toLocaleString('pt-BR')}
                    </span>
                  </div>

                  <h5 className="text-sm font-semibold text-slate-900">
                    {alert.title}
                  </h5>

                  <p className="text-xs text-slate-600 line-clamp-2">
                    {alert.message}
                  </p>

                  {alert.resolved && alert.resolution_notes && (
                    <div className="text-xs bg-emerald-50 text-emerald-800 p-2.5 rounded-md border border-emerald-200 mt-2">
                      <span className="font-semibold">Resolução:</span> {alert.resolution_notes}
                    </div>
                  )}
                </div>

                {!alert.resolved && (
                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlert(alert);
                        setResolutionNotes('');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md shadow-sm transition-colors cursor-pointer"
                    >
                      Tratar / Resolver
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal de Resolução de Alerta (Portal em document.body) */}
      {selectedAlert &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-md border border-slate-200">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  Resolver Alerta Operacional
                </h3>
                <button
                  type="button"
                  onClick={() => !isResolving && setSelectedAlert(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  aria-label="Fechar modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="my-4 p-3.5 bg-slate-50 rounded-md border border-slate-200 text-xs text-slate-700 space-y-1.5">
                <p>
                  <span className="font-semibold text-slate-900">Incidente:</span>{' '}
                  {selectedAlert.title}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Subsistema:</span>{' '}
                  {getSubsystemLabel(selectedAlert.subsystem)}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Mensagem:</span>{' '}
                  {selectedAlert.message}
                </p>
              </div>

              <div className="space-y-2 mb-6">
                <label className="block text-xs font-semibold text-slate-700">
                  Anotações de Resolução (obrigatório para auditoria)
                </label>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  rows={3}
                  placeholder="Descreva a ação corretiva tomada (ex: corrigido cálculo na competência, reprocessado AFD com cabeçalho retificado)..."
                  className="w-full text-xs p-3 bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedAlert(null)}
                  disabled={isResolving}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleResolveAlert}
                  disabled={isResolving || !resolutionNotes.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isResolving ? 'Salvando...' : 'Confirmar Resolução'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
