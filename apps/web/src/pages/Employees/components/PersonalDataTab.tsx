import { useState, useEffect } from "react";
import { Save, Loader2, AlertCircle, ExternalLink, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../../lib/apiClient";
import { useAuth } from "../../../contexts/AuthContext";
import { useCompany } from "../../../contexts/CompanyContext";

export default function PersonalDataTab({ workerId, initialData, onSaved }: any) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [duplicateWorker, setDuplicateWorker] = useState<{ id: string; full_name: string } | null>(null);

  const [formData, setFormData] = useState({
    full_name: "",
    social_name: "",
    cpf: "",
    rg: "",
    birth_date: "",
    gender: "",
    zip_code: "",
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
    country: "Brasil",
    reference_point: "",
    residence_type: "",
    requires_time_punch: true
  });

  useEffect(() => {
    if (initialData) {
      setFormData({
        full_name: initialData.full_name || "",
        social_name: initialData.social_name || "",
        cpf: initialData.cpf || "",
        rg: initialData.rg || "",
        birth_date: initialData.birth_date || "",
        gender: initialData.gender || "",
        zip_code: initialData.zip_code || "",
        street: initialData.street || "",
        number: initialData.number || "",
        complement: initialData.complement || "",
        neighborhood: initialData.neighborhood || "",
        city: initialData.city || "",
        state: initialData.state || "",
        country: initialData.country || "Brasil",
        reference_point: initialData.reference_point || "",
        residence_type: initialData.residence_type || "",
        requires_time_punch: initialData.requires_time_punch !== false
      });
    }
  }, [initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedCompanyId) {
      setErrorMsg("Selecione uma empresa no topo antes de cadastrar.");
      return;
    }
    
    const cpfDigits = formData.cpf.replace(/\D/g, "");
    if (cpfDigits.length !== 11) {
      setErrorMsg("CPF inválido. Informe os 11 dígitos do CPF.");
      return;
    }

    setErrorMsg("");
    setDuplicateWorker(null);
    setLoading(true);

    try {
      let tenantId = (user as any).tenant_id;
      if (!tenantId) {
        const { data: tenantData } = await supabase
          .from("tenant_users")
          .select("tenant_id")
          .eq("user_id", user.id)
          .single();
        tenantId = tenantData?.tenant_id;
      }

      if (!tenantId) throw new Error("Tenant não encontrado");

      const targetWorkerId = workerId || initialData?.id;
      const normalizedPayload = {
        ...formData,
        cpf: cpfDigits,
        state: formData.state ? formData.state.trim().toUpperCase().slice(0, 2) : "",
        birth_date: formData.birth_date || null
      };

      // Novo modelo unificado (v2.0): workers já contém os dados da pessoa e exige company_id na política RLS
      if (!targetWorkerId) {
        const workerPayload = {
          tenant_id: tenantId,
          company_id: selectedCompanyId,
          ...normalizedPayload
        };

        const { data: workerObj, error: workerError } = await supabase
          .from("workers")
          .insert([workerPayload])
          .select("id")
          .single();

        if (workerError) throw workerError;

        onSaved(workerObj.id); // Avisa o Profile que temos um novo worker
      } else {
        const { error } = await supabase
          .from("workers")
          .update(normalizedPayload)
          .eq("id", targetWorkerId);
          
        if (error) throw error;
        onSaved(targetWorkerId); // Mantém no mesmo
      }

    } catch (err: any) {
      console.error("Erro ao salvar dados pessoais:", err);
      const errMsg = String(err?.message || "");
      // Tratamento para CPF duplicado (violação da constraint unique)
      if (err?.code === '23505' || (errMsg.toLowerCase().includes('cpf') && errMsg.toLowerCase().includes('duplicate'))) {
        const cleanCpf = formData.cpf.replace(/\D/g, "");
        try {
          const { data: existing } = await supabase
            .from("workers")
            .select("id, full_name")
            .eq("cpf", cleanCpf)
            .maybeSingle();
          if (existing?.id) {
            setDuplicateWorker({ id: existing.id, full_name: existing.full_name || "Colaborador" });
            setErrorMsg(`Já existe um colaborador cadastrado com este CPF neste sistema (${existing.full_name}). Abra o cadastro existente para continuar ou vincular contrato.`);
          } else {
            setErrorMsg("Já existe uma pessoa cadastrada com este CPF neste sistema (em outra empresa/filial da organização).");
          }
        } catch {
          setErrorMsg("Já existe uma pessoa cadastrada com este CPF neste sistema.");
        }
      } else {
        setErrorMsg(errMsg || "Ocorreu um erro ao salvar os dados.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="text-red-500 mt-0.5 shrink-0" size={18} />
            <p className="text-sm text-red-700">{errorMsg}</p>
          </div>
          {duplicateWorker && (
            <button
              type="button"
              onClick={() => navigate(`/funcionarios/${duplicateWorker.id}`)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition-colors"
            >
              <ExternalLink size={14} />
              <span>Abrir cadastro de {duplicateWorker.full_name}</span>
            </button>
          )}
        </div>
      )}

      {/* Identificação */}
      <div className="card p-6">
        <h2 className="text-base font-semibold text-slate-800 mb-6 pb-2 border-b border-slate-100">Identificação Civil</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-sm font-medium text-slate-700">Nome Completo <span className="text-red-500">*</span></label>
            <input
              type="text"
              required
              className="input"
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
            />
          </div>
          
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Nome Social</label>
            <input
              type="text"
              className="input"
              value={formData.social_name}
              onChange={(e) => setFormData({ ...formData, social_name: e.target.value })}
            />
          </div>
          
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Gênero (eSocial)</label>
            <select
              className="input"
              value={formData.gender}
              onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
            >
              <option value="">Selecione...</option>
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">CPF <span className="text-red-500">*</span></label>
            <input
              type="text"
              required
              className="input"
              value={formData.cpf}
              onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">RG</label>
            <input
              type="text"
              className="input"
              value={formData.rg}
              onChange={(e) => setFormData({ ...formData, rg: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Data de Nascimento</label>
            <input
              type="date"
              className="input"
              value={formData.birth_date}
              onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* Controle de Ponto Eletrônico */}
      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`p-2.5 rounded-lg border shrink-0 ${formData.requires_time_punch ? 'bg-primary-50 text-primary-600 border-primary-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              <Clock size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">Controle de Ponto Eletrônico</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {formData.requires_time_punch
                  ? "Ativo: o colaborador realiza marcação de ponto e compõe espelhos, cartões e alertas de inconsistência."
                  : "Dispensado (ex.: PJ, sócio ou Art. 62 CLT): oculta o relógio de ponto no Portal do Colaborador e não gera faltas ou marcações no ponto."}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={formData.requires_time_punch}
            onClick={() => setFormData({ ...formData, requires_time_punch: !formData.requires_time_punch })}
            className="inline-flex items-center gap-3 shrink-0 cursor-pointer select-none"
          >
            <span className={`text-xs font-semibold ${formData.requires_time_punch ? 'text-primary-700' : 'text-slate-500'}`}>
              {formData.requires_time_punch ? 'Bate ponto' : 'Não bate ponto'}
            </span>
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                formData.requires_time_punch ? 'bg-primary-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  formData.requires_time_punch ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Endereço */}
      <div className="card p-6">
        <h2 className="text-base font-semibold text-slate-800 mb-6 pb-2 border-b border-slate-100">Endereço (eSocial)</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-sm font-medium text-slate-700">CEP</label>
            <input
              type="text"
              className="input"
              value={formData.zip_code}
              onChange={(e) => setFormData({ ...formData, zip_code: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 md:col-span-4">
            <label className="text-sm font-medium text-slate-700">Logradouro / Rua</label>
            <input
              type="text"
              className="input"
              value={formData.street}
              onChange={(e) => setFormData({ ...formData, street: e.target.value })}
            />
          </div>
          
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-sm font-medium text-slate-700">Número</label>
            <input
              type="text"
              className="input"
              value={formData.number}
              onChange={(e) => setFormData({ ...formData, number: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 md:col-span-4">
            <label className="text-sm font-medium text-slate-700">Complemento</label>
            <input
              type="text"
              className="input"
              value={formData.complement}
              onChange={(e) => setFormData({ ...formData, complement: e.target.value })}
            />
          </div>

          <div className="space-y-1.5 md:col-span-3">
            <label className="text-sm font-medium text-slate-700">Bairro</label>
            <input
              type="text"
              className="input"
              value={formData.neighborhood}
              onChange={(e) => setFormData({ ...formData, neighborhood: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-sm font-medium text-slate-700">Cidade</label>
            <input
              type="text"
              className="input"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
            />
          </div>
          <div className="space-y-1.5 md:col-span-1">
            <label className="text-sm font-medium text-slate-700">UF</label>
            <input
              type="text"
              className="input uppercase"
              maxLength={2}
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
            />
          </div>
        </div>
      </div>


    </form>
  );
}
