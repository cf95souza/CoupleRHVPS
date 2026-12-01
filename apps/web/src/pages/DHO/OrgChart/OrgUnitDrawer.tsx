import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Building2,
  Crown,
  Users,
  Plus,
  Trash2,
  Search,
  ShieldCheck,
  CalendarClock,
  Check,
  Loader2,
  GitBranchPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  APPROVAL_POLICY_LABELS,
  ApprovalPolicy,
  AvailableOrgWorker,
  dhoService,
  LEADERSHIP_TYPE_LABELS,
  LeadershipType,
  OrgTreeNode,
  OrgUnitFlat,
  OrgUnitType,
  UNIT_TYPE_LABELS,
} from '../../../services/dho/dhoService';
import { confirmDialog } from '../../../components/ConfirmDialogProvider';

interface OrgUnitDrawerProps {
  isOpen: boolean;
  mode: 'create' | 'manage';
  unit: OrgTreeNode | null;
  defaultParentId?: string | null;
  defaultCompanyId?: string | null;
  allUnits: OrgUnitFlat[];
  availableWorkers: AvailableOrgWorker[];
  canManage: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onCreateSubunit: (parentId: string) => void;
}

type DrawerTab = 'dados' | 'lideres' | 'membros';

const COLOR_PRESETS = [
  '#0f1a57',
  '#1a44f5',
  '#3366ff',
  '#0284c7',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#dc2626',
  '#334155',
];

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const OrgUnitDrawer: React.FC<OrgUnitDrawerProps> = ({
  isOpen,
  mode,
  unit,
  defaultParentId = null,
  defaultCompanyId = null,
  allUnits,
  availableWorkers,
  canManage,
  onClose,
  onSaved,
  onCreateSubunit,
}) => {
  const [tab, setTab] = useState<DrawerTab>('dados');
  const [saving, setSaving] = useState(false);

  // Campos da unidade
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [unitType, setUnitType] = useState<OrgUnitType>('AREA');
  const [parentUnitId, setParentUnitId] = useState<string>('');
  const [approvalPolicy, setApprovalPolicy] = useState<ApprovalPolicy>('ANY_LEADER');
  const [colorHex, setColorHex] = useState('#3366ff');

  // Formulário de Líder
  const [leaderSearch, setLeaderSearch] = useState('');
  const [selectedLeaderWorkerId, setSelectedLeaderWorkerId] = useState('');
  const [leadershipType, setLeadershipType] = useState<LeadershipType>('PRIMARY');
  const [canApproveVacations, setCanApproveVacations] = useState(true);
  const [canApproveTime, setCanApproveTime] = useState(true);
  const [canViewTimeBank, setCanViewTimeBank] = useState(true);
  const [validFrom, setValidFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState('');

  // Formulário de Membro
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberWorkerId, setSelectedMemberWorkerId] = useState('');
  const [memberRoleLabel, setMemberRoleLabel] = useState('');
  const [memberPrimary, setMemberPrimary] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'create' || !unit) {
      setTab('dados');
      setName('');
      setCode('');
      setDescription('');
      setUnitType(defaultParentId ? 'AREA' : 'DIRECTORATE');
      setParentUnitId(defaultParentId || '');
      setApprovalPolicy('ANY_LEADER');
      setColorHex('#3366ff');
    } else {
      setName(unit.name);
      setCode(unit.code || '');
      setDescription(unit.description || '');
      setUnitType(unit.unit_type);
      setParentUnitId(unit.parent_unit_id || '');
      setApprovalPolicy(unit.approval_policy);
      setColorHex(unit.color_hex || '#3366ff');
    }
    setLeaderSearch('');
    setSelectedLeaderWorkerId('');
    setLeadershipType(unit && unit.leaders.length > 0 ? 'CO_LEADER' : 'PRIMARY');
    setValidFrom(new Date().toISOString().slice(0, 10));
    setValidUntil('');
    setMemberSearch('');
    setSelectedMemberWorkerId('');
    setMemberRoleLabel('');
    setMemberPrimary(true);
  }, [isOpen, mode, unit, defaultParentId]);

  const filteredLeaderCandidates = useMemo(() => {
    const existingIds = new Set((unit?.leaders || []).map((l) => l.worker_id));
    const q = leaderSearch.trim().toLowerCase();
    return availableWorkers
      .filter((w) => !existingIds.has(w.worker_id))
      .filter(
        (w) =>
          !q ||
          w.full_name.toLowerCase().includes(q) ||
          (w.position_title || '').toLowerCase().includes(q) ||
          (w.department_name || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [availableWorkers, unit, leaderSearch]);

  const filteredMemberCandidates = useMemo(() => {
    const existingIds = new Set((unit?.members || []).map((m) => m.worker_id));
    const q = memberSearch.trim().toLowerCase();
    return availableWorkers
      .filter((w) => !existingIds.has(w.worker_id))
      .filter(
        (w) =>
          !q ||
          w.full_name.toLowerCase().includes(q) ||
          (w.position_title || '').toLowerCase().includes(q) ||
          (w.department_name || '').toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [availableWorkers, unit, memberSearch]);

  const selectableParents = useMemo(() => {
    return allUnits.filter((u) => !unit || u.id !== unit.id);
  }, [allUnits, unit]);

  if (!isOpen) return null;

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Informe o nome da unidade organizacional.');
      return;
    }

    try {
      setSaving(true);
      if (mode === 'create' || !unit) {
        await dhoService.createOrgUnit({
          company_id: defaultCompanyId && defaultCompanyId !== 'ALL' ? defaultCompanyId : null,
          parent_unit_id: parentUnitId || null,
          name: name.trim(),
          code: code.trim() || null,
          description: description.trim() || null,
          unit_type: unitType,
          approval_policy: approvalPolicy,
          color_hex: colorHex,
        });
        toast.success(`Unidade "${name.trim()}" criada no organograma!`);
        await onSaved();
        onClose();
      } else {
        await dhoService.updateOrgUnit(unit.id, {
          parent_unit_id: parentUnitId || null,
          name: name.trim(),
          code: code.trim() || null,
          description: description.trim() || null,
          unit_type: unitType,
          approval_policy: approvalPolicy,
          color_hex: colorHex,
        });
        toast.success('Unidade atualizada com sucesso!');
        await onSaved();
      }
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar unidade organizacional.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async () => {
    if (!unit) return;
    const confirmed = await confirmDialog({
      title: `Desativar unidade "${unit.name}"?`,
      message:
        'A unidade será desativada do organograma ativo. Eventuais subunidades filhas serão automaticamente movidas para o nível superior.',
      confirmText: 'Sim, desativar',
      isDestructive: true,
    });
    if (!confirmed) return;

    try {
      setSaving(true);
      await dhoService.deleteOrgUnit(unit.id);
      toast.success('Unidade removida do organograma.');
      await onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao desativar unidade.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit || !selectedLeaderWorkerId) {
      toast.error('Selecione um colaborador para atribuir como líder.');
      return;
    }
    try {
      setSaving(true);
      await dhoService.addUnitLeader(unit.id, {
        worker_id: selectedLeaderWorkerId,
        leadership_type: leadershipType,
        can_approve_vacations: canApproveVacations,
        can_approve_time_adjustments: canApproveTime,
        can_view_time_bank: canViewTimeBank,
        valid_from: validFrom || undefined,
        valid_until: leadershipType === 'INTERIM' && validUntil ? validUntil : validUntil || null,
      });
      toast.success('Liderança vinculada com sucesso!');
      setSelectedLeaderWorkerId('');
      setValidUntil('');
      await onSaved();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao vincular líder.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveLeader = async (leaderId: string, leaderName?: string) => {
    if (!unit) return;
    const confirmed = await confirmDialog({
      title: 'Remover vínculo de liderança?',
      message: `Remover ${leaderName || 'este líder'} da liderança de "${unit.name}"?`,
      confirmText: 'Remover',
      isDestructive: true,
    });
    if (!confirmed) return;

    try {
      setSaving(true);
      await dhoService.removeUnitLeader(unit.id, leaderId);
      toast.success('Líder removido da unidade.');
      await onSaved();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao remover líder.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit || !selectedMemberWorkerId) {
      toast.error('Selecione um colaborador para vincular à equipe.');
      return;
    }
    try {
      setSaving(true);
      await dhoService.addUnitMember(unit.id, {
        worker_id: selectedMemberWorkerId,
        is_primary_unit: memberPrimary,
        role_label: memberRoleLabel.trim() || null,
      });
      toast.success('Colaborador vinculado à unidade!');
      setSelectedMemberWorkerId('');
      setMemberRoleLabel('');
      await onSaved();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao vincular colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (memberId: string, workerName?: string) => {
    if (!unit) return;
    const confirmed = await confirmDialog({
      title: 'Desvincular colaborador?',
      message: `Remover ${workerName || 'este colaborador'} da unidade "${unit.name}"?`,
      confirmText: 'Desvincular',
      isDestructive: true,
    });
    if (!confirmed) return;

    try {
      setSaving(true);
      await dhoService.removeUnitMember(unit.id, memberId);
      toast.success('Colaborador desvinculado.');
      await onSaved();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao desvincular colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const drawerContent = (
    <div className="fixed inset-0 z-[9999] flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />
      <aside className="relative w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-fade-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 shadow-sm"
              style={{ backgroundColor: colorHex }}
            >
              <Building2 size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate font-display">
                {mode === 'create' ? 'Nova Unidade no Organograma' : unit?.name}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'create'
                  ? 'Defina o nível hierárquico e a política de aprovação'
                  : `${UNIT_TYPE_LABELS[unit?.unit_type || 'AREA']} · ${unit?.leaders.length || 0} líder(es) · ${unit?.members.length || 0} membro(s)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Abas internas (somente no modo gestão) */}
        {mode === 'manage' && unit && (
          <div className="px-5 pt-2 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-white">
            <button
              type="button"
              onClick={() => setTab('dados')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'dados'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Building2 size={14} /> Dados & Estrutura
            </button>
            <button
              type="button"
              onClick={() => setTab('lideres')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'lideres'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Crown size={14} /> Líderes ({unit.leaders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('membros')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'membros'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users size={14} /> Equipe ({unit.members.length})
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* ABA 1: DADOS & ESTRUTURA */}
          {(mode === 'create' || tab === 'dados') && (
            <form id="org-unit-form" onSubmit={handleSaveUnit} className="space-y-4">
              {mode === 'manage' && unit && canManage && (
                <div className="p-3.5 rounded-xl bg-primary-50/70 border border-primary-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-primary-900">Expandir hierarquia</p>
                    <p className="text-[11px] text-primary-700">
                      Crie uma gerência, área ou time subordinado diretamente a esta unidade.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateSubunit(unit.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    <GitBranchPlus size={14} /> + Subunidade Filha
                  </button>
                </div>
              )}

              <div>
                <label className="input-label">Nome da Unidade / Área *</label>
                <input
                  type="text"
                  required
                  disabled={!canManage}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Diretoria Comercial, Squad Pagamentos, Loja Matriz"
                  className="input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="input-label">Tipo Organizacional</label>
                  <select
                    disabled={!canManage}
                    value={unitType}
                    onChange={(e) => setUnitType(e.target.value as OrgUnitType)}
                    className="input"
                  >
                    {(Object.keys(UNIT_TYPE_LABELS) as OrgUnitType[]).map((k) => (
                      <option key={k} value={k}>
                        {UNIT_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="input-label">Código Interno (Opcional)</label>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ex.: DIR-01, ENG-PAY"
                    className="input"
                  />
                </div>
              </div>

              <div>
                <label className="input-label">Unidade Superior (Responde a)</label>
                <select
                  disabled={!canManage}
                  value={parentUnitId}
                  onChange={(e) => setParentUnitId(e.target.value)}
                  className="input"
                >
                  <option value="">Nível Raiz (Topo do Organograma)</option>
                  {selectableParents.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({UNIT_TYPE_LABELS[u.unit_type]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="input-label">Política de Aprovação (Liderança Compartilhada)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['ANY_LEADER', 'ALL_LEADERS'] as ApprovalPolicy[]).map((pol) => (
                    <button
                      key={pol}
                      type="button"
                      disabled={!canManage}
                      onClick={() => setApprovalPolicy(pol)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        approvalPolicy === pol
                          ? 'border-primary-500 bg-primary-50/70 ring-1 ring-primary-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {APPROVAL_POLICY_LABELS[pol]}
                        </span>
                        {approvalPolicy === pol && <Check size={14} className="text-primary-600" />}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {pol === 'ANY_LEADER'
                          ? 'Se houver 2+ líderes, basta 1 aprovar férias/ponto.'
                          : 'Exige aprovação de todos os co-líderes ativos.'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="input-label">Cor de Identificação no Organograma</label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={!canManage}
                      onClick={() => setColorHex(hex)}
                      aria-label={`Cor ${hex}`}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        colorHex === hex ? 'border-slate-900 scale-110' : 'border-white shadow-sm'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="input-label">Descrição / Missão da Área (Opcional)</label>
                <textarea
                  rows={2}
                  disabled={!canManage}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Responsabilidades principais da unidade..."
                  className="input resize-none"
                />
              </div>

              {mode === 'manage' && unit && canManage && (
                <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDeleteUnit}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} /> Desativar Unidade
                  </button>
                </div>
              )}
            </form>
          )}

          {/* ABA 2: LÍDERES & LIDERANÇA COMPARTILHADA */}
          {mode === 'manage' && unit && tab === 'lideres' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                <ShieldCheck size={16} className="text-primary-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Liderança Compartilhada & Interina</p>
                  <p className="mt-0.5">
                    Você pode vincular <strong>2 ou mais líderes</strong> à mesma unidade (Co-Liderança) ou
                    definir um <strong>Líder Interino</strong> com data de início e fim para férias do titular.
                    Todos os líderes ativos recebem acesso automático ao <strong>Modo Líder no PWA</strong> e
                    entram na Matriz 360º.
                  </p>
                </div>
              </div>

              {/* Lista atual de líderes */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Líderes Vinculados ({unit.leaders.length})
                </h3>
                {unit.leaders.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60">
                    <Crown size={22} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-xs font-semibold text-slate-600">
                      Nenhum líder atribuído a esta unidade.
                    </p>
                  </div>
                ) : (
                  unit.leaders.map((leader) => (
                    <div
                      key={leader.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-primary-50 text-primary-700 font-bold text-xs flex items-center justify-center shrink-0 border border-primary-100">
                          {getInitials(leader.worker_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {leader.worker_name}
                            </p>
                            <span
                              className={
                                leader.leadership_type === 'PRIMARY'
                                  ? 'badge-info'
                                  : leader.leadership_type === 'CO_LEADER'
                                    ? 'badge-success'
                                    : 'badge-warning'
                              }
                            >
                              {LEADERSHIP_TYPE_LABELS[leader.leadership_type]}
                            </span>
                          </div>
                          {leader.position_title && (
                            <p className="text-xs text-slate-500 truncate">{leader.position_title}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {leader.can_approve_vacations && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                Aprova Férias
                              </span>
                            )}
                            {leader.can_approve_time_adjustments && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                Aprova Ponto
                              </span>
                            )}
                            {leader.can_view_time_bank && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                Vê Banco de Horas
                              </span>
                            )}
                          </div>
                          {leader.valid_until && (
                            <p className="text-[11px] text-amber-700 font-medium mt-1.5 flex items-center gap-1">
                              <CalendarClock size={12} /> Vigência: {leader.valid_from} até {leader.valid_until}
                            </p>
                          )}
                        </div>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLeader(leader.id, leader.worker_name)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                          title="Remover liderança"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Adicionar novo líder */}
              {canManage && (
                <form
                  onSubmit={handleAddLeader}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3.5"
                >
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Plus size={14} className="text-primary-600" /> Adicionar Líder / Co-Líder
                  </h4>

                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={leaderSearch}
                      onChange={(e) => setLeaderSearch(e.target.value)}
                      placeholder="Filtrar colaborador por nome ou cargo..."
                      className="input pl-9"
                    />
                  </div>

                  <select
                    required
                    value={selectedLeaderWorkerId}
                    onChange={(e) => setSelectedLeaderWorkerId(e.target.value)}
                    className="input"
                  >
                    <option value="">Selecione o colaborador...</option>
                    {filteredLeaderCandidates.map((w) => (
                      <option key={w.worker_id} value={w.worker_id}>
                        {w.full_name}
                        {w.position_title ? ` — ${w.position_title}` : ''}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['PRIMARY', 'CO_LEADER', 'INTERIM'] as LeadershipType[]).map((lt) => (
                      <button
                        key={lt}
                        type="button"
                        onClick={() => setLeadershipType(lt)}
                        className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          leadershipType === lt
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {LEADERSHIP_TYPE_LABELS[lt]}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="input-label">Vigência Início</label>
                      <input
                        type="date"
                        value={validFrom}
                        onChange={(e) => setValidFrom(e.target.value)}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="input-label">
                        Vigência Fim {leadershipType === 'INTERIM' ? '(Recomendado)' : '(Opcional)'}
                      </label>
                      <input
                        type="date"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="input"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={canApproveVacations}
                        onChange={(e) => setCanApproveVacations(e.target.checked)}
                        className="rounded border-slate-300 text-primary-600"
                      />
                      Aprovar Férias
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={canApproveTime}
                        onChange={(e) => setCanApproveTime(e.target.checked)}
                        className="rounded border-slate-300 text-primary-600"
                      />
                      Aprovar Ponto
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={canViewTimeBank}
                        onChange={(e) => setCanViewTimeBank(e.target.checked)}
                        className="rounded border-slate-300 text-primary-600"
                      />
                      Ver Banco de Horas
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={saving || !selectedLeaderWorkerId}
                    className="btn-primary w-full"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Crown size={15} />}
                    <span>Vincular Líder</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ABA 3: MEMBROS / EQUIPE */}
          {mode === 'manage' && unit && tab === 'membros' && (
            <div className="space-y-5">
              {/* Lista de membros */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Colaboradores na Unidade ({unit.members.length})
                </h3>
                {unit.members.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60">
                    <Users size={22} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-xs font-semibold text-slate-600">
                      Nenhum colaborador alocado diretamente nesta unidade.
                    </p>
                  </div>
                ) : (
                  unit.members.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(m.worker_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {m.worker_name}
                            </p>
                            {!m.is_primary_unit && (
                              <span className="badge-neutral">Matricial</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {m.role_label || m.position_title || 'Colaborador'}
                          </p>
                        </div>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.id, m.worker_name)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                          title="Desvincular colaborador"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Adicionar membro */}
              {canManage && (
                <form
                  onSubmit={handleAddMember}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                >
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Plus size={14} className="text-primary-600" /> Vincular Colaborador
                  </h4>

                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Buscar por nome ou cargo..."
                      className="input pl-9"
                    />
                  </div>

                  <select
                    required
                    value={selectedMemberWorkerId}
                    onChange={(e) => setSelectedMemberWorkerId(e.target.value)}
                    className="input"
                  >
                    <option value="">Selecione o colaborador...</option>
                    {filteredMemberCandidates.map((w) => (
                      <option key={w.worker_id} value={w.worker_id}>
                        {w.full_name}
                        {w.position_title ? ` — ${w.position_title}` : ''}
                      </option>
                    ))}
                  </select>

                  <div>
                    <label className="input-label">Papel na Unidade (Opcional)</label>
                    <input
                      type="text"
                      value={memberRoleLabel}
                      onChange={(e) => setMemberRoleLabel(e.target.value)}
                      placeholder="Ex.: Analista Sênior, Especialista, Assistente"
                      className="input"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberPrimary}
                      onChange={(e) => setMemberPrimary(e.target.checked)}
                      className="rounded border-slate-300 text-primary-600"
                    />
                    Definir como unidade principal deste colaborador (desmarque para alocação matricial)
                  </label>

                  <button
                    type="submit"
                    disabled={saving || !selectedMemberWorkerId}
                    className="btn-primary w-full"
                  >
                    {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                    <span>Vincular à Equipe</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer (somente na aba de dados) */}
        {(mode === 'create' || tab === 'dados') && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-end gap-2.5">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancelar
            </button>
            {canManage && (
              <button
                type="submit"
                form="org-unit-form"
                disabled={saving}
                className="btn-primary"
              >
                {saving && <Loader2 size={15} className="animate-spin" />}
                <span>{mode === 'create' ? 'Criar Unidade' : 'Salvar Alterações'}</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );

  return createPortal(drawerContent, document.body);
};
