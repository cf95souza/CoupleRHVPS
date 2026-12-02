import { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Calculator, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../../lib/apiClient';
import { toast } from 'sonner';

interface InssBracket {
  id?: string;
  bracket_number: number;
  base_limit: number;
  aliquot: number;
}

interface IrrfBracket {
  id?: string;
  bracket_number: number;
  base_limit: number | null;
  aliquot: number;
  deduction: number;
}

export default function LegalTablesForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'general' | 'inss' | 'irrf'>('general');

  const [formData, setFormData] = useState({
    code: '',
    description: '',
    valid_from: '',
    valid_to: '',
    is_active: true,
  });

  const [generalParams, setGeneralParams] = useState({
    minimum_wage: 0,
    inss_ceiling: 0,
    dependent_deduction: 0,
    simplified_discount: 0,
    family_salary_value: 0,
    family_salary_ceiling: 0,
    fgts_standard_aliquot: 8,
    fgts_apprentice_aliquot: 2,
    irrf_exemption_limit: 5000,
    irrf_reduction_formula_limit: 7350,
    irrf_reduction_a: 978.62,
    irrf_reduction_b: 0.133145,
  });

  const [inssBrackets, setInssBrackets] = useState<InssBracket[]>([]);
  const [irrfBrackets, setIrrfBrackets] = useState<IrrfBracket[]>([]);

  useEffect(() => {
    if (isEditing) {
      fetchVersion();
    }
  }, [id]);

  async function fetchVersion() {
    setLoading(true);
    try {
      const { data: versionData, error: versionError } = await supabase
        .from('legal_versions')
        .select('*')
        .eq('id', id)
        .single();

      if (versionError) throw versionError;

      setFormData({
        code: versionData.code || versionData.version_name || '',
        description: versionData.description || versionData.source || '',
        valid_from: versionData.valid_from ? String(versionData.valid_from).slice(0, 10) : '',
        valid_to: versionData.valid_to ? String(versionData.valid_to).slice(0, 10) : '',
        is_active: versionData.is_active !== false,
      });

      // Parâmetros gerais
      const { data: generalData, error: generalError } = await supabase
        .from('general_legal_parameters')
        .select('*')
        .eq('legal_version_id', id)
        .maybeSingle();

      if (generalError) throw generalError;

      if (generalData) {
        setGeneralParams({
          minimum_wage: Number(generalData.minimum_wage) || 0,
          inss_ceiling: Number(generalData.inss_ceiling) || 0,
          dependent_deduction: Number(generalData.dependent_deduction) || 0,
          simplified_discount: Number(generalData.simplified_discount) || 0,
          family_salary_value: Number(generalData.family_salary_value ?? generalData.family_salary_quota) || 0,
          family_salary_ceiling: Number(generalData.family_salary_ceiling ?? generalData.family_salary_limit) || 0,
          fgts_standard_aliquot: Number(generalData.fgts_standard_aliquot) || 8,
          fgts_apprentice_aliquot: Number(generalData.fgts_apprentice_aliquot) || 2,
          irrf_exemption_limit: Number(generalData.irrf_exemption_limit) || 0,
          irrf_reduction_formula_limit: Number(generalData.irrf_reduction_formula_limit) || 0,
          irrf_reduction_a:
            generalData.irrf_reduction_a !== undefined && generalData.irrf_reduction_a !== null
              ? Number(generalData.irrf_reduction_a)
              : 978.62,
          irrf_reduction_b:
            generalData.irrf_reduction_b !== undefined && generalData.irrf_reduction_b !== null
              ? Number(generalData.irrf_reduction_b)
              : 0.133145,
        });
      }

      // Faixas INSS
      const { data: inssData, error: inssError } = await supabase
        .from('inss_parameters')
        .select('*')
        .eq('legal_version_id', id)
        .order('bracket_number');

      if (inssError) throw inssError;

      if (inssData && inssData.length > 0) {
        setInssBrackets(
          inssData.map((b: any) => ({
            id: b.id,
            bracket_number: Number(b.bracket_number),
            base_limit: Number(b.base_limit) || 0,
            aliquot: Number(b.aliquot) || 0,
          }))
        );
      }

      // Faixas IRRF
      const { data: irrfData, error: irrfError } = await supabase
        .from('irrf_parameters')
        .select('*')
        .eq('legal_version_id', id)
        .order('bracket_number');

      if (irrfError) throw irrfError;

      if (irrfData && irrfData.length > 0) {
        setIrrfBrackets(
          irrfData.map((b: any) => ({
            id: b.id,
            bracket_number: Number(b.bracket_number),
            base_limit: b.base_limit !== null && b.base_limit !== undefined ? Number(b.base_limit) : null,
            aliquot: Number(b.aliquot) || 0,
            deduction: Number(b.deduction) || 0,
          }))
        );
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Erro ao buscar versão legal');
      navigate('/configuracoes/tabelas-legais');
    } finally {
      setLoading(false);
    }
  }

  function addInssBracket() {
    setInssBrackets((prev) => [
      ...prev,
      { bracket_number: prev.length + 1, base_limit: 0, aliquot: 0 },
    ]);
  }

  function removeInssBracket(index: number) {
    setInssBrackets((prev) =>
      prev.filter((_, i) => i !== index).map((b, i) => ({ ...b, bracket_number: i + 1 }))
    );
  }

  function updateInssBracket(index: number, field: keyof InssBracket, value: string) {
    setInssBrackets((prev) =>
      prev.map((b, i) => {
        if (i !== index) return b;
        return { ...b, [field]: parseFloat(value) || 0 };
      })
    );
  }

  function addIrrfBracket() {
    setIrrfBrackets((prev) => [
      ...prev,
      { bracket_number: prev.length + 1, base_limit: null, aliquot: 0, deduction: 0 },
    ]);
  }

  function removeIrrfBracket(index: number) {
    setIrrfBrackets((prev) =>
      prev.filter((_, i) => i !== index).map((b, i) => ({ ...b, bracket_number: i + 1 }))
    );
  }

  function updateIrrfBracket(index: number, field: keyof IrrfBracket, value: string) {
    setIrrfBrackets((prev) =>
      prev.map((b, i) => {
        if (i !== index) return b;
        if (field === 'base_limit') {
          return { ...b, [field]: value === '' ? null : parseFloat(value) };
        }
        return { ...b, [field]: parseFloat(value) || 0 };
      })
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    try {
      let versionId = id;

      const versionPayload = {
        code: formData.code.trim(),
        description: formData.description.trim() || formData.code.trim(),
        valid_from: formData.valid_from,
        valid_to: formData.valid_to ? formData.valid_to : null,
        is_active: formData.is_active,
      };

      if (isEditing) {
        const { error } = await supabase.from('legal_versions').update(versionPayload).eq('id', id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('legal_versions')
          .insert(versionPayload)
          .select()
          .single();
        if (error) throw error;
        versionId = data.id;
      }

      // Garante inss_ceiling preenchido (se 0, usa o teto da última faixa INSS)
      const maxInssLimit = inssBrackets.reduce((max, b) => Math.max(max, Number(b.base_limit) || 0), 0);
      const effectiveInssCeiling =
        Number(generalParams.inss_ceiling) > 0 ? Number(generalParams.inss_ceiling) : maxInssLimit;

      // Parâmetros Gerais — upsert por legal_version_id
      const generalPayload = {
        legal_version_id: versionId,
        minimum_wage: Number(generalParams.minimum_wage) || 0,
        inss_ceiling: effectiveInssCeiling,
        dependent_deduction: Number(generalParams.dependent_deduction) || 0,
        simplified_discount: Number(generalParams.simplified_discount) || 0,
        family_salary_value: Number(generalParams.family_salary_value) || 0,
        family_salary_ceiling: Number(generalParams.family_salary_ceiling) || 0,
        fgts_standard_aliquot: Number(generalParams.fgts_standard_aliquot) || 8,
        fgts_apprentice_aliquot: Number(generalParams.fgts_apprentice_aliquot) || 2,
        irrf_exemption_limit: Number(generalParams.irrf_exemption_limit) || 0,
        irrf_reduction_formula_limit: Number(generalParams.irrf_reduction_formula_limit) || 0,
        irrf_reduction_a: Number(generalParams.irrf_reduction_a) || 0,
        irrf_reduction_b: Number(generalParams.irrf_reduction_b) || 0,
      };

      if (isEditing) {
        const { data: existing } = await supabase
          .from('general_legal_parameters')
          .select('id')
          .eq('legal_version_id', id)
          .maybeSingle();

        if (existing) {
          const { error: genErr } = await supabase
            .from('general_legal_parameters')
            .update(generalPayload)
            .eq('legal_version_id', id);
          if (genErr) throw genErr;
        } else {
          const { error: genErr } = await supabase
            .from('general_legal_parameters')
            .insert(generalPayload);
          if (genErr) throw genErr;
        }
      } else {
        const { error: genErr } = await supabase
          .from('general_legal_parameters')
          .insert(generalPayload);
        if (genErr) throw genErr;
      }

      // Faixas INSS — delete + re-insert item a item
      if (isEditing) {
        const { error: delInssErr } = await supabase
          .from('inss_parameters')
          .delete()
          .eq('legal_version_id', id);
        if (delInssErr) throw delInssErr;
      }
      for (let i = 0; i < inssBrackets.length; i++) {
        const b = inssBrackets[i];
        const { error: inssErr } = await supabase.from('inss_parameters').insert({
          legal_version_id: versionId,
          bracket_number: i + 1,
          base_limit: Number(b.base_limit) || 0,
          aliquot: Number(b.aliquot) || 0,
        });
        if (inssErr) throw inssErr;
      }

      // Faixas IRRF — delete + re-insert item a item
      if (isEditing) {
        const { error: delIrrfErr } = await supabase
          .from('irrf_parameters')
          .delete()
          .eq('legal_version_id', id);
        if (delIrrfErr) throw delIrrfErr;
      }
      for (let i = 0; i < irrfBrackets.length; i++) {
        const b = irrfBrackets[i];
        const { error: irrfErr } = await supabase.from('irrf_parameters').insert({
          legal_version_id: versionId,
          bracket_number: i + 1,
          base_limit: b.base_limit !== null && b.base_limit !== undefined ? Number(b.base_limit) : null,
          aliquot: Number(b.aliquot) || 0,
          deduction: Number(b.deduction) || 0,
        });
        if (irrfErr) throw irrfErr;
      }

      toast.success('Versão de parâmetros legais salva com sucesso!');
      navigate('/configuracoes/tabelas-legais');
    } catch (error: any) {
      console.error('Error saving:', error);
      toast.error('Erro ao salvar versão: ' + (error?.message || 'Verifique os campos informados.'));
    } finally {
      setSaving(false);
    }
  }

  const handleGeneralChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setGeneralParams((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const tabs = [
    { key: 'general' as const, label: 'Parâmetros Gerais' },
    { key: 'inss' as const, label: `Faixas INSS (${inssBrackets.length})` },
    { key: 'irrf' as const, label: `Faixas IRRF (${irrfBrackets.length})` },
  ];

  return (
    <div className="animate-fade-up space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <Link
          to="/configuracoes/tabelas-legais"
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display flex items-center gap-2">
            <Calculator className="text-primary-500" />
            {isEditing ? 'Editar Parâmetros Legais' : 'Nova Versão de Parâmetros'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure as tabelas oficiais de INSS, IRRF, Salário Mínimo, Salário-Família e FGTS lidas pelo motor de folha.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identificação da Versão */}
        <div className="panel">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Identificação da Versão</h2>
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_active}
                onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
              />
              Versão Ativa
            </label>
          </div>
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="col-span-2 md:col-span-1">
              <label className="input-label">Código da Versão</label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="Ex: LEGAL_2026 ou LEGAL_2027"
                className="input-field font-mono"
              />
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="input-label">Descrição / Base Legal</label>
              <input
                type="text"
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Ex: Tabelas Oficiais 2026 — Portaria Interministerial + Lei 15.270/2025"
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">Vigência Início</label>
              <input
                type="date"
                required
                value={formData.valid_from}
                onChange={(e) => setFormData({ ...formData, valid_from: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="input-label">Vigência Fim</label>
              <input
                type="date"
                value={formData.valid_to}
                onChange={(e) => setFormData({ ...formData, valid_to: e.target.value })}
                className="input-field"
              />
              <p className="text-xs text-slate-400 mt-1">Deixe em branco se for a versão vigente atual</p>
            </div>
          </div>
        </div>

        {/* Abas de conteúdo */}
        <div className="panel">
          <div className="border-b border-slate-200">
            <nav className="flex -mb-px">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-6 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === tab.key
                      ? 'border-primary-500 text-primary-600'
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {/* TAB: Parâmetros Gerais */}
          {activeTab === 'general' && (
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="input-label">Salário Mínimo (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="minimum_wage"
                  value={generalParams.minimum_wage}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Teto do INSS (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="inss_ceiling"
                  value={generalParams.inss_ceiling}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Dedução p/ Dependente (IRRF)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="dependent_deduction"
                  value={generalParams.dependent_deduction}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Desconto Simplificado IRRF (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="simplified_discount"
                  value={generalParams.simplified_discount}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Cota Salário-Família (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="family_salary_value"
                  value={generalParams.family_salary_value}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Teto Salário-Família (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="family_salary_ceiling"
                  value={generalParams.family_salary_ceiling}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Alíquota FGTS (Padrão %)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="fgts_standard_aliquot"
                  value={generalParams.fgts_standard_aliquot}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Alíquota FGTS (Aprendiz %)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  name="fgts_apprentice_aliquot"
                  value={generalParams.fgts_apprentice_aliquot}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Isenção IRRF (Redutor até R$)</label>
                <input
                  type="number"
                  step="0.01"
                  name="irrf_exemption_limit"
                  value={generalParams.irrf_exemption_limit}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Limite Fórmula Redutor IRRF (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  name="irrf_reduction_formula_limit"
                  value={generalParams.irrf_reduction_formula_limit}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Redutor IRRF - Termo A (Fixo)</label>
                <input
                  type="number"
                  step="0.01"
                  name="irrf_reduction_a"
                  value={generalParams.irrf_reduction_a}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
                <p className="text-xs text-slate-400 mt-1">Padrão 2026: 978,62</p>
              </div>
              <div>
                <label className="input-label">Redutor IRRF - Coeficiente B</label>
                <input
                  type="number"
                  step="0.000001"
                  name="irrf_reduction_b"
                  value={generalParams.irrf_reduction_b}
                  onChange={handleGeneralChange}
                  className="input-field"
                />
                <p className="text-xs text-slate-400 mt-1">Padrão 2026: 0,133145</p>
              </div>
            </div>
          )}

          {/* TAB: Faixas INSS */}
          {activeTab === 'inss' && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-700">Tabela Progressiva INSS</h3>
                  <p className="text-xs text-slate-400">
                    Cada faixa é calculada progressivamente por intervalo. A última faixa define o teto previdenciário.
                  </p>
                </div>
                <button type="button" onClick={addInssBracket} className="btn-primary !py-1.5 !px-3 !text-sm">
                  <Plus size={16} /> Faixa
                </button>
              </div>

              {inssBrackets.length === 0 ? (
                <div className="text-center p-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                  <p className="text-sm text-slate-500">Nenhuma faixa cadastrada. Clique em "Faixa" para adicionar.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left font-semibold text-slate-600">
                        <th className="pb-2 px-2 w-16">#</th>
                        <th className="pb-2 px-2">Limite da Faixa (R$)</th>
                        <th className="pb-2 px-2">Alíquota (%)</th>
                        <th className="pb-2 px-2 w-16"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inssBrackets.map((bracket, index) => (
                        <tr key={index} className="hover:bg-slate-50">
                          <td className="py-2 px-2 font-bold text-slate-400">{index + 1}</td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              required
                              value={bracket.base_limit}
                              onChange={(e) => updateInssBracket(index, 'base_limit', e.target.value)}
                              placeholder="Ex: 1621.00"
                              className="input-field !py-1.5"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              required
                              value={bracket.aliquot}
                              onChange={(e) => updateInssBracket(index, 'aliquot', e.target.value)}
                              className="input-field !py-1.5"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => removeInssBracket(index)}
                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-xs text-blue-700">
                <strong>Como funciona:</strong> O INSS é progressivo por faixa (EC 103/2019). Ex.: Faixa 1 cobra 7,5% até R$ 1.621,00; Faixa 2 cobra 9% sobre o que excede R$ 1.621,00 até R$ 2.902,84, e assim por diante até o teto.
              </div>
            </div>
          )}

          {/* TAB: Faixas IRRF */}
          {activeTab === 'irrf' && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-700">Tabela Progressiva IRRF</h3>
                  <p className="text-xs text-slate-400">
                    Faixas com alíquota e parcela a deduzir. A primeira faixa é de isenção (alíquota 0%) e a última fica sem limite.
                  </p>
                </div>
                <button type="button" onClick={addIrrfBracket} className="btn-primary !py-1.5 !px-3 !text-sm">
                  <Plus size={16} /> Faixa
                </button>
              </div>

              {irrfBrackets.length === 0 ? (
                <div className="text-center p-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                  <p className="text-sm text-slate-500">Nenhuma faixa cadastrada. Clique em "Faixa" para adicionar.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left font-semibold text-slate-600">
                        <th className="pb-2 px-2 w-16">#</th>
                        <th className="pb-2 px-2">Limite da Faixa (R$)</th>
                        <th className="pb-2 px-2">Alíquota (%)</th>
                        <th className="pb-2 px-2">Parcela a Deduzir (R$)</th>
                        <th className="pb-2 px-2 w-16"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {irrfBrackets.map((bracket, index) => (
                        <tr key={index} className="hover:bg-slate-50">
                          <td className="py-2 px-2 font-bold text-slate-400">{index + 1}</td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              value={bracket.base_limit ?? ''}
                              onChange={(e) => updateIrrfBracket(index, 'base_limit', e.target.value)}
                              placeholder="Vazio = sem limite (última faixa)"
                              className="input-field !py-1.5"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              required
                              value={bracket.aliquot}
                              onChange={(e) => updateIrrfBracket(index, 'aliquot', e.target.value)}
                              className="input-field !py-1.5"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              required
                              value={bracket.deduction}
                              onChange={(e) => updateIrrfBracket(index, 'deduction', e.target.value)}
                              className="input-field !py-1.5"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => removeIrrfBracket(index)}
                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-700">
                <strong>Redutor 2026 (Lei 15.270/2025):</strong> A isenção expandida até R$ 5.000,00 e a fórmula de redução gradual até R$ 7.350,00 são configuradas na aba <strong>Parâmetros Gerais</strong>.
              </div>
            </div>
          )}
        </div>

        {/* Botões */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to="/configuracoes/tabelas-legais"
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors"
          >
            Cancelar
          </Link>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Save size={18} />
                <span>Salvar Versão</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
