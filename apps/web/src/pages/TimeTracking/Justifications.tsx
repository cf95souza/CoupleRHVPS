import { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Edit2,
  Trash2,
  Power,
  Building2,
  Globe,
  Check,
  X,
  Loader2,
  Paperclip,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCompany } from '../../contexts/CompanyContext';
import { confirmDialog } from '../../components/ConfirmDialogProvider';
import {
  TimeJustificationService,
  type TimeJustificationRecord,
  type JustificationCategory,
  type JustificationAbonoMode,
} from '../../services/timeTracking/timeJustificationService';

const CATEGORY_LABELS: Record<JustificationCategory, { label: string; badgeClass: string }> = {
  MANUAL_PUNCH: { label: 'Marcação Manual', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  ABONO: { label: 'Abono / Falta', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  BOTH: { label: 'Manual & Abono', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
};

const ABONO_MODE_LABELS: Record<JustificationAbonoMode, string> = {
  FULL_DAY: 'Abona o Dia Inteiro',
  PARTIAL: 'Abono Parcial (Horas)',
  JUSTIFICATION_ONLY: 'Somente Registro / Inclusão',
};

interface FormState {
  scope: 'COMPANY' | 'GLOBAL';
  code: string;
  name: string;
  description: string;
  category: JustificationCategory;
  legal_basis: string;
  abono_mode: JustificationAbonoMode;
  requires_notes: boolean;
  requires_attachment: boolean;
  is_active: boolean;
  sort_order: number;
}

const DEFAULT_FORM: FormState = {
  scope: 'COMPANY',
  code: '',
  name: '',
  description: '',
  category: 'ABONO',
  legal_basis: '',
  abono_mode: 'FULL_DAY',
  requires_notes: true,
  requires_attachment: false,
  is_active: true,
  sort_order: 100,
};

export default function TimeJustifications() {
  const { selectedCompanyId, selectedCompany } = useCompany();

  const [items, setItems] = useState<TimeJustificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | JustificationCategory>('ALL');
  const [includeInactive, setIncludeInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TimeJustificationRecord | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);

  const companyDisplayName = selectedCompany?.trade_name || selectedCompany?.corporate_name || 'Empresa Selecionada';

  const loadJustifications = async () => {
    setLoading(true);
    try {
      const list = await TimeJustificationService.list({
        companyId: selectedCompanyId || undefined,
        includeInactive: true,
      });
      setItems(list);
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || 'Erro ao carregar justificativas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJustifications();
  }, [selectedCompanyId]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (!includeInactive && !item.is_active) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.code || '').toLowerCase().includes(q) ||
        (item.legal_basis || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    });
  }, [items, includeInactive, categoryFilter, searchTerm]);

  const stats = useMemo(() => {
    const active = items.filter((i) => i.is_active).length;
    const companySpecific = items.filter((i) => i.company_id !== null).length;
    const globalDefaults = items.filter((i) => i.company_id === null).length;
    return { active, companySpecific, globalDefaults };
  }, [items]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      ...DEFAULT_FORM,
      scope: selectedCompanyId ? 'COMPANY' : 'GLOBAL',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: TimeJustificationRecord) => {
    setEditingItem(item);
    setForm({
      scope: item.company_id ? 'COMPANY' : 'GLOBAL',
      code: item.code || '',
      name: item.name,
      description: item.description || '',
      category: item.category,
      legal_basis: item.legal_basis || '',
      abono_mode: item.abono_mode,
      requires_notes: item.requires_notes,
      requires_attachment: item.requires_attachment,
      is_active: item.is_active,
      sort_order: item.sort_order ?? 100,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || form.name.trim().length < 2) {
      toast.error('Informe o nome da justificativa (mínimo 2 caracteres).');
      return;
    }

    if (form.scope === 'COMPANY' && !selectedCompanyId && !editingItem?.company_id) {
      toast.error('Selecione uma empresa no cabeçalho para cadastrar uma justificativa exclusiva.');
      return;
    }

    const targetCompanyId =
      form.scope === 'GLOBAL'
        ? null
        : editingItem?.company_id || selectedCompanyId || null;

    setSaving(true);
    try {
      const payload = {
        company_id: targetCompanyId,
        code: form.code.trim() ? form.code.trim().toUpperCase() : null,
        name: form.name.trim(),
        description: form.description.trim() ? form.description.trim() : null,
        category: form.category,
        legal_basis: form.legal_basis.trim() ? form.legal_basis.trim() : null,
        abono_mode: form.abono_mode,
        requires_notes: form.requires_notes,
        requires_attachment: form.requires_attachment,
        is_active: form.is_active,
        sort_order: Number(form.sort_order) || 100,
      };

      if (editingItem) {
        await TimeJustificationService.update(editingItem.id, payload);
        toast.success('Justificativa atualizada com sucesso!');
      } else {
        await TimeJustificationService.create(payload);
        toast.success('Justificativa cadastrada com sucesso!');
      }

      setModalOpen(false);
      await loadJustifications();
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || 'Erro ao salvar justificativa.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: TimeJustificationRecord) => {
    try {
      await TimeJustificationService.update(item.id, { is_active: !item.is_active });
      toast.success(!item.is_active ? 'Justificativa ativada.' : 'Justificativa inativada.');
      await loadJustifications();
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || 'Não foi possível alterar o status.');
    }
  };

  const handleDelete = async (item: TimeJustificationRecord) => {
    const confirmed = await confirmDialog(
      `Deseja remover a justificativa "${item.name}"? Batidas e abonos já gravados no histórico serão mantidos intactos.`
    );
    if (!confirmed) return;

    try {
      await TimeJustificationService.remove(item.id);
      toast.success('Justificativa removida.');
      await loadJustifications();
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || 'Não foi possível remover a justificativa.');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ativas no Catálogo</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.active}</p>
          <p className="text-xs text-slate-500 mt-1">Disponíveis em marcações e abonos</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Exclusivas da Empresa</p>
          <p className="text-2xl font-bold text-primary-700 mt-1 tabular-nums">{stats.companySpecific}</p>
          <p className="text-xs text-slate-500 mt-1 truncate">{companyDisplayName}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Padrão da Organização</p>
          <p className="text-2xl font-bold text-slate-700 mt-1 tabular-nums">{stats.globalDefaults}</p>
          <p className="text-xs text-slate-500 mt-1">Compartilhadas com todas as empresas</p>
        </div>
      </div>

      {/* Ações e Filtros */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por nome, código ou base legal..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'MANUAL_PUNCH', 'ABONO', 'BOTH'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat === 'ALL' ? 'Todas' : CATEGORY_LABELS[cat].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
            />
            Mostrar inativas
          </label>

          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 rounded-md shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Justificativa</span>
          </button>
        </div>
      </div>

      {/* Lista / Tabela Responsiva */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center p-12 gap-2 text-slate-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
            <span>Carregando justificativas...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center p-12">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">Nenhuma justificativa encontrada</p>
            <p className="text-xs text-slate-500 mt-1">
              Cadastre justificativas específicas para {companyDisplayName} ou ajuste os filtros acima.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-4">Justificativa / Base Legal</th>
                    <th className="py-3 px-4">Escopo</th>
                    <th className="py-3 px-4">Aplicação</th>
                    <th className="py-3 px-4">Regras</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems.map((item) => {
                    const cat = CATEGORY_LABELS[item.category];
                    return (
                      <tr key={item.id} className={`hover:bg-slate-50/70 transition-colors ${!item.is_active ? 'opacity-60' : ''}`}>
                        <td className="py-3.5 px-4 max-w-md">
                          <div className="flex items-center gap-2">
                            {item.code && (
                              <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 rounded border border-slate-200">
                                {item.code}
                              </span>
                            )}
                            <span className="font-semibold text-slate-900">{item.name}</span>
                          </div>
                          {item.description && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{item.description}</p>
                          )}
                          {item.legal_basis && (
                            <p className="text-[11px] text-slate-400 mt-0.5">{item.legal_basis}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.company_id ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-primary-50 text-primary-700 border border-primary-200">
                              <Building2 className="w-3 h-3" />
                              Exclusiva da Empresa
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              <Globe className="w-3 h-3" />
                              Padrão Global
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border ${cat.badgeClass}`}>
                            {cat.label}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-1">{ABONO_MODE_LABELS[item.abono_mode]}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                              {item.requires_notes ? 'Detalhamento obrigatório' : 'Detalhamento opcional'}
                            </span>
                            {item.requires_attachment && (
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <Paperclip className="w-3.5 h-3.5" />
                                Recomenda comprovante
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            title={item.is_active ? 'Clique para inativar' : 'Clique para ativar'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              item.is_active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            {item.is_active ? 'Ativa' : 'Inativa'}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="Editar"
                              className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              title="Remover"
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const cat = CATEGORY_LABELS[item.category];
                return (
                  <div key={item.id} className={`p-4 space-y-2.5 ${!item.is_active ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.code && (
                            <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 rounded border border-slate-200">
                              {item.code}
                            </span>
                          )}
                          <h4 className="font-semibold text-sm text-slate-900">{item.name}</h4>
                        </div>
                        {item.description && (
                          <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-slate-500 hover:text-primary-600 rounded-md"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded-md border font-medium ${cat.badgeClass}`}>{cat.label}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                        {item.company_id ? 'Empresa' : 'Global'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.is_active ? 'Ativa' : 'Inativa'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Criar / Editar Justificativa */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-md border border-slate-200 w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingItem ? 'Editar Justificativa de Ponto' : 'Nova Justificativa de Ponto'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure os motivos disponíveis para marcações manuais e abonos no espelho.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Escopo */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Escopo de Visibilidade
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, scope: 'COMPANY' })}
                    disabled={!selectedCompanyId && !editingItem?.company_id}
                    className={`p-3 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                      form.scope === 'COMPANY'
                        ? 'bg-primary-50 border-primary-400 text-primary-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Exclusiva desta Empresa</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 truncate">{companyDisplayName}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, scope: 'GLOBAL' })}
                    className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                      form.scope === 'GLOBAL'
                        ? 'bg-slate-800 border-slate-800 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Globe className="w-3.5 h-3.5" />
                      <span>Padrão Global (Todas)</span>
                    </div>
                    <p className={`text-[11px] mt-1 ${form.scope === 'GLOBAL' ? 'text-slate-300' : 'text-slate-500'}`}>
                      Disponível em todas as empresas
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome / Título da Justificativa *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    placeholder="Ex.: Atestado Odontológico / Visita Externa"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Código</label>
                  <input
                    type="text"
                    maxLength={20}
                    placeholder="Ex.: ATD"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md font-mono uppercase focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Onde é Utilizada *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as JustificationCategory })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  >
                    <option value="MANUAL_PUNCH">Marcação Manual</option>
                    <option value="ABONO">Abono / Justificativa de Falta</option>
                    <option value="BOTH">Ambos (Manual &amp; Abono)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Efeito no Ponto *</label>
                  <select
                    value={form.abono_mode}
                    onChange={(e) => setForm({ ...form, abono_mode: e.target.value as JustificationAbonoMode })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  >
                    <option value="FULL_DAY">Abona o Dia Inteiro</option>
                    <option value="PARTIAL">Abono Parcial (Horas)</option>
                    <option value="JUSTIFICATION_ONLY">Somente Registro / Inclusão</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Base Legal (Opcional)</label>
                  <input
                    type="text"
                    maxLength={180}
                    placeholder="Ex.: Art. 473 CLT / Acordo Coletivo"
                    value={form.legal_basis}
                    onChange={(e) => setForm({ ...form, legal_basis: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ordem</label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Texto Padrão Automático (Opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Se preenchido, este texto será sugerido automaticamente ao selecionar esta justificativa."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:outline-none resize-none text-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requires_notes}
                    onChange={(e) => setForm({ ...form, requires_notes: e.target.checked })}
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                  />
                  Exigir detalhamento em texto
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requires_attachment}
                    onChange={(e) => setForm({ ...form, requires_attachment: e.target.checked })}
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                  />
                  Recomendar comprovante / atestado
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary px-5 py-2 text-sm inline-flex items-center gap-2 rounded-md shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{editingItem ? 'Salvar Alterações' : 'Cadastrar Justificativa'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
