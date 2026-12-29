import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Clock,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  ShieldCheck,
  ShieldAlert,
  Download,
  Camera,
  WifiOff,
  Navigation,
  ExternalLink,
  RefreshCw,
  LogIn,
  Coffee,
  RotateCcw,
  LogOut,
  Check,
  Lock,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  validateAntiSpoofingAndMultiGeofence,
  type AllowedWorkplaceConfig,
  type AntiSpoofingGeoResult,
} from '@couplerh/payroll-core';
import {
  enqueueOfflinePunch,
  listOfflinePunches,
  syncOfflinePunches,
} from '../../lib/offlinePunchQueue';
import { pontoEnterpriseService } from '../../services/timeTracking/pontoEnterpriseService';
import {
  STANDARD_DAILY_STEPS,
  getNextPunchStep,
  type PunchSequenceStep,
} from '../../utils/punchSequence';

interface TodayPunchLite {
  id?: string;
  original_timestamp?: string;
  punched_at?: string;
  entry_type?: string;
  punch_type?: string;
  entry_type_label?: string;
}

interface TimePunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractId: string;
  workerName: string;
  workerCpf: string;
  companyName: string;
  companyCnpj: string;
  todayPunches?: TodayPunchLite[];
  onPunchSuccess?: () => void;
}

interface PunchReceipt {
  punch_id: string;
  nsr: number;
  punched_at: string;
  receipt_code: string;
  entry_type: string;
  entry_type_label: string;
  sequence_index?: number | null;
  sha256_hash: string;
  qr_code_data_url?: string;
  verification_url?: string;
  offline_queued?: boolean;
  geofence_status?: string;
}

function formatShortTime(ts?: string | null): string {
  if (!ts) return '--:--';
  try {
    const dt = new Date(ts);
    if (Number.isNaN(dt.getTime())) return '--:--';
    return dt.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    });
  } catch {
    return '--:--';
  }
}

function getStepIcon(step: PunchSequenceStep, size = 18) {
  switch (step.punchType) {
    case 'ENTRY':
      return <LogIn size={size} />;
    case 'INTERVAL_START':
      return <Coffee size={size} />;
    case 'INTERVAL_END':
      return <RotateCcw size={size} />;
    case 'EXIT':
      return <LogOut size={size} />;
  }
}

function getThemeStyles(theme: PunchSequenceStep['theme']) {
  switch (theme) {
    case 'emerald':
      return {
        badge: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40',
        glow: 'from-emerald-500/25 via-teal-500/10 to-transparent',
        iconBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
        cta: 'from-emerald-500 via-emerald-600 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-500/30',
        ring: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
      };
    case 'amber':
      return {
        badge: 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40',
        glow: 'from-amber-500/25 via-orange-500/10 to-transparent',
        iconBg: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
        cta: 'from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/30',
        ring: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
      };
    case 'sky':
      return {
        badge: 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40',
        glow: 'from-sky-500/25 via-blue-500/10 to-transparent',
        iconBg: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
        cta: 'from-sky-500 via-blue-600 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 shadow-sky-500/30',
        ring: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
      };
    case 'violet':
      return {
        badge: 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40',
        glow: 'from-violet-500/25 via-indigo-500/10 to-transparent',
        iconBg: 'bg-violet-500/20 text-violet-300 border-violet-400/30',
        cta: 'from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 shadow-violet-500/30',
        ring: 'border-violet-400/60 bg-violet-500/15 text-violet-200',
      };
  }
}

export const TimePunchModal: React.FC<TimePunchModalProps> = ({
  isOpen,
  onClose,
  contractId,
  workerName,
  workerCpf,
  companyName,
  companyCnpj,
  todayPunches: initialTodayPunches = [],
  onPunchSuccess,
}) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [liveTodayPunches, setLiveTodayPunches] = useState<TodayPunchLite[]>(initialTodayPunches);
  const [geoState, setGeoState] = useState<{
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    error: string | null;
    loading: boolean;
  }>({
    latitude: null,
    longitude: null,
    accuracy: null,
    error: null,
    loading: true,
  });
  const [receipt, setReceipt] = useState<PunchReceipt | null>(null);

  const [workplaces, setWorkplaces] = useState<AllowedWorkplaceConfig[]>([]);
  const [isTelework, setIsTelework] = useState(false);
  const [portalPunchDisabled, setPortalPunchDisabled] = useState(false);
  const [geofenceResult, setGeofenceResult] = useState<AntiSpoofingGeoResult | null>(null);
  const [geofenceLoading, setGeofenceLoading] = useState(true);

  const [selfieConsentActive, setSelfieConsentActive] = useState(false);
  const [selfieBase64, setSelfieBase64] = useState<string | null>(null);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);

  const requestGpsLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoState({
        latitude: null,
        longitude: null,
        accuracy: null,
        error: 'Geolocalização não suportada neste dispositivo.',
        loading: false,
      });
      return;
    }

    setGeoState((prev) => ({ ...prev, loading: true, error: null }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoState({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          error: null,
          loading: false,
        });
      },
      () => {
        setGeoState({
          latitude: null,
          longitude: null,
          accuracy: null,
          error: 'Permissão de GPS negada ou indisponível.',
          loading: false,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !contractId) return;
    let mounted = true;
    setGeofenceLoading(true);
    setSelfieBase64(null);
    setLiveTodayPunches(initialTodayPunches);

    Promise.all([
      pontoEnterpriseService.fetchPortalWorkplaces().catch(() => ({ isTelework: false, workplaces: [] })),
      pontoEnterpriseService.fetchLgpdConsents().catch(() => []),
      listOfflinePunches().catch(() => []),
      pontoEnterpriseService.fetchTodayPortalPunches().catch(() => null),
    ])
      .then(([wpRes, consents, offlineQueue, freshToday]) => {
        if (!mounted) return;
        setPortalPunchDisabled(wpRes?.allowPortalTimePunch === false);
        setIsTelework(Boolean(wpRes?.isTelework));
        setWorkplaces(
          (wpRes?.workplaces || []).map((w: any) => ({
            id: w.id,
            name: w.name,
            latitude: w.latitude !== null ? Number(w.latitude) : null,
            longitude: w.longitude !== null ? Number(w.longitude) : null,
            radius_meters: Number(w.radius_meters || 50),
            enforce_geofence: Boolean(w.enforce_geofence),
            max_accuracy_meters: Number(w.max_accuracy_meters || 150),
            allow_external_audit: Boolean(w.allow_external_audit),
          }))
        );
        const hasSelfieConsent = (consents || []).some(
          (c: any) => c.consent_category === 'BIOMETRIC_SELFIE_PUNCH' && c.granted && !c.revoked_at
        );
        setSelfieConsentActive(hasSelfieConsent);
        setPendingOfflineCount(offlineQueue.length);
        if (Array.isArray(freshToday)) {
          setLiveTodayPunches(freshToday);
        }
      })
      .finally(() => {
        if (mounted) setGeofenceLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, contractId]);

  useEffect(() => {
    if (!isOpen) {
      setReceipt(null);
      return;
    }
    requestGpsLocation();
  }, [isOpen, requestGpsLocation]);

  useEffect(() => {
    if (geofenceLoading || geoState.loading) return;
    const result = validateAntiSpoofingAndMultiGeofence({
      userLat: geoState.latitude,
      userLon: geoState.longitude,
      userAccuracy: geoState.accuracy,
      workplaces,
      isTelework,
    });
    setGeofenceResult(result);
  }, [geoState, workplaces, isTelework, geofenceLoading]);

  if (!isOpen) return null;

  const effectiveTodayCount = liveTodayPunches.length + pendingOfflineCount;
  const nextStep = getNextPunchStep(effectiveTodayCount);
  const themeStyles = getThemeStyles(nextStep.theme);

  const handleSelfieSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSelfieBase64(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleSyncOfflineNow = async () => {
    try {
      const res = await syncOfflinePunches((punches) => pontoEnterpriseService.syncOfflinePunches(punches));
      setPendingOfflineCount(res.remaining);
      if (res.synced > 0) {
        toast.success(`${res.synced} batida(s) offline sincronizada(s) com o servidor!`);
        const fresh = await pontoEnterpriseService.fetchTodayPortalPunches().catch(() => null);
        if (Array.isArray(fresh)) setLiveTodayPunches(fresh);
        if (onPunchSuccess) onPunchSuccess();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao sincronizar fila offline.');
    }
  };

  const handleRegisterPunch = async () => {
    if (!contractId) {
      toast.error('Contrato de trabalho não identificado.');
      return;
    }
    if (portalPunchDisabled) {
      toast.error('A marcação de ponto eletrônico pelo portal está desabilitada para esta empresa.');
      return;
    }

    setLoading(true);
    const clientUuid = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    const deviceTimestamp = new Date().toISOString();

    const queueOfflineFallback = async () => {
      await enqueueOfflinePunch({
        clientUuid,
        punchType: nextStep.punchType,
        latitude: geoState.latitude,
        longitude: geoState.longitude,
        accuracy: geoState.accuracy,
        isMockLocation: false,
        deviceFingerprint: navigator.userAgent,
        deviceTimestamp,
        selfieBase64,
        selfieMimeType: 'image/jpeg',
        createdAt: deviceTimestamp,
      });
      const queue = await listOfflinePunches();
      setPendingOfflineCount(queue.length);
      setReceipt({
        punch_id: clientUuid,
        nsr: 0,
        punched_at: deviceTimestamp,
        receipt_code: `OFFLINE-${clientUuid.slice(0, 8).toUpperCase()}`,
        entry_type: nextStep.punchType,
        entry_type_label: nextStep.label,
        sequence_index: nextStep.order,
        sha256_hash: 'AGUARDANDO_SINCRONIZACAO_OFFLINE_PWA',
        offline_queued: true,
      });
      toast.warning('Sem conexão: batida salva com segurança na fila offline PWA.');
    };

    try {
      if (!navigator.onLine) {
        await queueOfflineFallback();
        return;
      }

      // A sequência oficial é calculada e garantida no servidor (server-side)
      const data = await pontoEnterpriseService.registerPunch({
        latitude: geoState.latitude,
        longitude: geoState.longitude,
        accuracy: geoState.accuracy,
        isMockLocation: false,
        deviceFingerprint: navigator.userAgent,
        deviceTimestamp,
        syncOrigin: 'ONLINE_API',
        clientUuid,
        selfieBase64: selfieBase64 || undefined,
        selfieMimeType: 'image/jpeg',
      });

      setReceipt({
        punch_id: data.punch_id || data.id,
        nsr: Number(data.nsr || 0),
        punched_at: data.punched_at,
        receipt_code: data.receipt_code,
        entry_type: data.punch_type || nextStep.punchType,
        entry_type_label: data.entry_type_label || nextStep.label,
        sequence_index: data.sequence_index || nextStep.order,
        sha256_hash: data.sha256_hash,
        qr_code_data_url: data.qr_code_data_url,
        verification_url: data.verification_url,
        geofence_status: data.geofence_status,
      });
      toast.success(`${data.entry_type_label || nextStep.label} registrada com sucesso!`);
      if (onPunchSuccess) onPunchSuccess();
    } catch (err: any) {
      const isNetworkErr = !navigator.onLine || String(err?.message || '').includes('Failed to fetch');
      if (isNetworkErr) {
        await queueOfflineFallback();
      } else {
        toast.error(err?.message || 'Erro ao registrar ponto.');
      }
    } finally {
      setLoading(false);
    }
  };

  const formattedHours = String(currentTime.getHours()).padStart(2, '0');
  const formattedMinutes = String(currentTime.getMinutes()).padStart(2, '0');
  const formattedSeconds = String(currentTime.getSeconds()).padStart(2, '0');
  const fullDateLabel = currentTime.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const blocked = geofenceResult ? !geofenceResult.isAllowed : false;
  const waiting = geoState.loading || geofenceLoading;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Relógio de Ponto Eletrônico"
    >
      <div className="bg-white rounded-[28px] shadow-2xl shadow-slate-950/40 border border-slate-200/80 max-w-md w-full overflow-hidden max-h-[94vh] flex flex-col animate-fade-up">
        {/* ━━━━ CABEÇALHO + MOSTRADOR DIGITAL PREMIUM ━━━━ */}
        <div className="relative bg-gradient-to-br from-[#070b18] via-[#0e162e] to-[#111c3a] px-6 pt-5 pb-6 text-white overflow-hidden shrink-0">
          {/* Glow ambiental dinâmico pela etapa */}
          <div
            className={`absolute -top-16 -right-12 w-56 h-56 rounded-full bg-gradient-to-br ${themeStyles.glow} blur-3xl pointer-events-none`}
          />
          <div className="absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

          {/* Barra superior */}
          <div className="relative z-10 flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center backdrop-blur-sm">
                <Clock size={18} className="text-emerald-300" />
              </div>
              <div>
                <p className="text-xs font-extrabold tracking-tight text-white leading-tight">
                  Relógio de Ponto REP-P
                </p>
                <p className="text-[10px] text-slate-400 font-medium">
                  Portaria MTP 671/2021 · Sequência Automática
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relógio de ponto"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {!receipt ? (
            <>
              {/* Mostrador Digital de Alto Impacto */}
              <div className="relative z-10 text-center py-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 capitalize mb-1.5">
                  {fullDateLabel}
                </p>
                <div className="inline-flex items-baseline justify-center gap-1 font-mono tabular-nums select-none">
                  <span className="text-5xl sm:text-[54px] font-black tracking-tight text-white drop-shadow-sm">
                    {formattedHours}
                  </span>
                  <span className="text-4xl font-black text-emerald-400/90 animate-pulse px-0.5">:</span>
                  <span className="text-5xl sm:text-[54px] font-black tracking-tight text-white drop-shadow-sm">
                    {formattedMinutes}
                  </span>
                  <span className="ml-1.5 px-2 py-0.5 rounded-lg bg-white/10 border border-white/10 text-sm font-extrabold text-emerald-300 self-center">
                    {formattedSeconds}
                  </span>
                </div>
              </div>

              {/* Próxima Marcação Automática (Sem escolha manual) */}
              <div className="relative z-10 mt-4 rounded-2xl bg-white/[0.06] border border-white/10 p-3.5 backdrop-blur-md">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${themeStyles.iconBg}`}
                    >
                      {getStepIcon(nextStep, 20)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${themeStyles.badge}`}>
                          {nextStep.order}ª Batida {nextStep.order <= 4 ? 'de 4' : '· Extra'}
                        </span>
                      </div>
                      <p className="text-base font-extrabold text-white tracking-tight mt-0.5 truncate">
                        {nextStep.label}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 bg-white/10 px-2 py-1 rounded-lg"
                      title="A ordem das batidas é automática e validada pelo servidor"
                    >
                      <Lock size={10} className="text-emerald-300" /> Automático
                    </span>
                  </div>
                </div>

                {/* Timeline Visual dos 4 Marcos da Jornada */}
                <div className="grid grid-cols-4 gap-1.5 mt-3.5 pt-3 border-t border-white/10">
                  {STANDARD_DAILY_STEPS.map((step, idx) => {
                    const recorded = liveTodayPunches[idx];
                    const isDone = Boolean(recorded);
                    const isCurrent = !isDone && idx === effectiveTodayCount;
                    return (
                      <div
                        key={step.order}
                        className={`rounded-xl px-1.5 py-2 text-center border transition-all ${
                          isDone
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                            : isCurrent
                            ? `${themeStyles.ring} shadow-sm`
                            : 'bg-white/[0.03] border-white/5 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-wider truncate">
                          {isDone && <Check size={10} className="text-emerald-400 shrink-0" />}
                          {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0" />}
                          <span className="truncate">{step.shortLabel}</span>
                        </div>
                        <p className="text-[11px] font-mono font-extrabold tabular-nums mt-0.5">
                          {isDone
                            ? formatShortTime(recorded.punched_at || recorded.original_timestamp)
                            : isCurrent
                            ? 'Agora'
                            : '--:--'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="relative z-10 text-center py-2">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 mb-2">
                <CheckCircle2 size={30} />
              </div>
              <h3 className="text-xl font-extrabold text-white tracking-tight">
                {receipt.entry_type_label} Registrada!
              </h3>
              <p className="text-xs text-emerald-200/90 mt-0.5 font-mono">
                {new Date(receipt.punched_at).toLocaleTimeString('pt-BR')} ·{' '}
                {receipt.offline_queued ? 'Salva na Fila Offline' : `NSR ${String(receipt.nsr).padStart(9, '0')}`}
              </p>
            </div>
          )}
        </div>

        {/* ━━━━ CORPO DO MODAL ━━━━ */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto bg-white">
          {pendingOfflineCount > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
              <span className="flex items-center gap-1.5 font-semibold">
                <WifiOff size={15} className="shrink-0" /> {pendingOfflineCount} batida(s) aguardando sincronização
              </span>
              <button
                type="button"
                onClick={handleSyncOfflineNow}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0"
              >
                Sincronizar
              </button>
            </div>
          )}

          {!receipt ? (
            <>
              {/* Bloco de Localização & Cerca Eletrônica */}
              <div
                className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
                  waiting
                    ? 'bg-slate-50 border-slate-200'
                    : blocked
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-emerald-50/60 border-emerald-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        waiting
                          ? 'bg-slate-200/80 text-slate-600'
                          : blocked
                          ? 'bg-rose-100 text-rose-600'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {waiting ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Navigation size={15} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {geoState.loading
                          ? 'Obtendo localização GPS...'
                          : geoState.latitude
                          ? `GPS Ativo · Precisão ±${geoState.accuracy}m`
                          : geoState.error || 'GPS indisponível'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {geofenceResult?.message ||
                          (workplaces.length > 0
                            ? `${workplaces.length} local(is) autorizado(s) para marcação`
                            : 'Validando cerca eletrônica...')}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={requestGpsLocation}
                    disabled={geoState.loading}
                    title="Atualizar GPS"
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw size={14} className={geoState.loading ? 'animate-spin' : ''} />
                  </button>
                </div>

                {geofenceResult && (
                  <div className="flex items-center justify-between pt-1.5 border-t border-black/5 text-[11px]">
                    <span className="flex items-center gap-1 text-slate-600 font-medium">
                      <ShieldCheck size={13} className={blocked ? 'text-rose-500' : 'text-emerald-600'} />
                      {blocked ? 'Libere a permissão de GPS no navegador' : 'Pronto para registrar com validade legal'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        geofenceResult.isAllowed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {geofenceResult.isAllowed ? 'LIBERADO' : 'BLOQUEADO'}
                    </span>
                  </div>
                )}
              </div>

              {selfieConsentActive && (
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-2">
                  <label className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                    <Camera size={14} /> Selfie Opcional (Consentimento LGPD Ativo)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleSelfieSelected}
                    className="text-xs w-full text-slate-700"
                  />
                </div>
              )}

              {/* Botão Principal Único (Sem seleção manual de tipo) */}
              {portalPunchDisabled && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <ShieldAlert size={16} className="shrink-0 text-rose-600" />
                  <span>A marcação de ponto pelo Portal do Colaborador está desabilitada para esta empresa.</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleRegisterPunch}
                disabled={loading || blocked || waiting || portalPunchDisabled}
                className={`w-full py-4 px-5 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] ${
                  blocked || portalPunchDisabled
                    ? 'bg-rose-100 text-rose-700 border border-rose-200 cursor-not-allowed'
                    : waiting
                    ? 'bg-slate-200 text-slate-500 cursor-wait'
                    : `bg-gradient-to-r ${themeStyles.cta} text-white shadow-xl cursor-pointer`
                }`}
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Registrando {nextStep.label}...
                  </>
                ) : waiting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Validando GPS e Contrato...
                  </>
                ) : blocked ? (
                  <>
                    <ShieldAlert size={18} /> Cerca Eletrônica / GPS Obrigatório
                  </>
                ) : (
                  <>
                    {getStepIcon(nextStep, 18)}
                    <span>
                      Registrar {nextStep.order}ª Batida · {nextStep.label}
                    </span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1.5">
                <Sparkles size={12} className="text-primary-500" />
                Debounce 60s · Assinatura SHA-256 · Comprovante REP-P imediato
              </p>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 font-mono text-[11px]">
                <div className="text-center border-b border-slate-200 pb-2">
                  <p className="font-bold text-xs text-slate-800">COMPROVANTE REP-P · PORTARIA MTP 671/2021</p>
                </div>
                <p>EMPREGADOR: {companyName} ({companyCnpj})</p>
                <p>EMPREGADO: {workerName} ({workerCpf})</p>
                <p className="font-bold text-primary-700">
                  MARCAÇÃO: {receipt.sequence_index ? `${receipt.sequence_index}ª Batida · ` : ''}
                  {receipt.entry_type_label}
                </p>
                <p>DATA/HORA: {new Date(receipt.punched_at).toLocaleString('pt-BR')}</p>
                <p>NSR: {receipt.offline_queued ? 'PENDENTE (OFFLINE PWA)' : String(receipt.nsr).padStart(9, '0')}</p>
                <p>RECIBO: {receipt.receipt_code}</p>
                <p className="break-all text-[9px] text-slate-500">SHA-256: {receipt.sha256_hash}</p>

                {receipt.qr_code_data_url ? (
                  <div className="pt-2 flex flex-col items-center">
                    <img
                      src={receipt.qr_code_data_url}
                      alt="QR Code Verificação REP-P"
                      className="w-32 h-32 rounded-xl border border-slate-200 bg-white p-1"
                    />
                    <a
                      href={`/verificar-ponto/${receipt.receipt_code}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 text-[11px] text-primary-600 font-sans font-bold hover:underline flex items-center gap-1"
                    >
                      Conferência Pública REP-P <ExternalLink size={11} />
                    </a>
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-100 rounded-xl text-amber-900 font-sans text-[11px] flex items-center gap-1.5">
                    <AlertTriangle size={14} /> Comprovante definitivo com QR Code será emitido ao sincronizar.
                  </div>
                )}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download size={15} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                >
                  Concluir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TimePunchModal;
