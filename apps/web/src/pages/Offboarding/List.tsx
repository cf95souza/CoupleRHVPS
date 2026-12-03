import { useState, useEffect } from "react";
import { Search, UserMinus, ChevronRight, Loader2, Edit2, FileText, Trash2, CheckCircle2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/apiClient";
import { formatDate } from "../../lib/dateUtils";
import TRCTViewer from "./components/TRCTViewer";
import { Pagination } from "../../components/Pagination";
import { toast } from "sonner";
import { confirmDialog } from "../../components/ConfirmDialogProvider";

interface Termination {
  id: string;
  contract_id: string;
  last_working_day: string;
  notice_period_type?: string;
  net_amount?: number;
  status: string;
  calculated_trct: any;
  employment_contracts: {
    base_salary: number;
    workers: {
      people: {
        full_name: string;
        cpf: string;
      };
    } | null;
    companies: {
      corporate_name: string;
      cnpj: string;
    } | null;
  } | null;
}

export default function TerminationsList() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [terminations, setTerminations] = useState<Termination[]>([]);
  const [loading, setLoading] = useState(true);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);
  const [selectedTRCT, setSelectedTRCT] = useState<Termination | null>(null);

  useEffect(() => {
    fetchTerminations();
  }, []);

  const fetchTerminations = async () => {
    setLoading(true);
    try {
      const { data: termsData, error: termsError } = await supabase
        .from("terminations")
        .select("*")
        .order("last_working_day", { ascending: false });

      if (termsError) throw termsError;

      if (!termsData || termsData.length === 0) {
        setTerminations([]);
        setLoading(false);
        return;
      }

      const contractIds = termsData.map((t) => t.contract_id);
      
      const { data: contractsData, error: contractsError } = await supabase
        .from("employment_contracts")
        .select(`
          id,
          base_salary,
          workers (
            people (
              full_name,
              cpf
            )
          ),
          companies (
            corporate_name,
            cnpj
          )
        `)
        .in("id", contractIds);

      if (contractsError) throw contractsError;

      const contractsMap = new Map();
      contractsData?.forEach((c) => contractsMap.set(c.id, c));

      const mergedData = termsData.map((t) => ({
        ...t,
        employment_contracts: contractsMap.get(t.contract_id) || null,
      }));

      setTerminations(mergedData as any);
    } catch (error) {
      console.error("Error fetching terminations:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (term: Termination) => {
    const name = term.employment_contracts?.workers?.people?.full_name || "este desligamento";
    if (!await confirmDialog(`Deseja realmente excluir a simulação/processo de desligamento de ${name}?`)) return;
    try {
      const { error } = await supabase.from("terminations").delete().eq("id", term.id);
      if (error) throw error;
      toast.success("Processo de desligamento excluído.");
      setTerminations((prev) => prev.filter((item) => item.id !== term.id));
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir processo de desligamento.");
    }
  };

  const handleApprove = async (term: Termination) => {
    const name = term.employment_contracts?.workers?.people?.full_name || "este colaborador";
    if (!await confirmDialog(`Deseja efetivar o desligamento de ${name}? O contrato será encerrado como Desligado.`)) return;
    try {
      const { error: termErr } = await supabase
        .from("terminations")
        .update({ status: "APPROVED" })
        .eq("id", term.id);
      if (termErr) throw termErr;

      const isWorked = term.notice_period_type === "WORKED";
      const { error: contractErr } = await supabase
        .from("employment_contracts")
        .update({
          status: isWorked ? "ACTIVE" : "TERMINATED",
          termination_date: term.last_working_day,
        })
        .eq("id", term.contract_id);
      if (contractErr) throw contractErr;

      toast.success("Desligamento efetivado com sucesso!");
      setTerminations((prev) =>
        prev.map((item) => (item.id === term.id ? { ...item, status: "APPROVED" } : item))
      );
    } catch (err: any) {
      toast.error(err?.message || "Erro ao efetivar desligamento.");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "CALCULATED":
      case "DRAFT":
      case "SIMULATED":
        return { label: "Simulação", cls: "bg-amber-50 text-amber-700 border-amber-200" };
      case "APPROVED":
        return { label: "Efetivado", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
      case "PAID":
      case "CLOSED":
        return { label: "Pago / Concluído", cls: "bg-slate-100 text-slate-700 border-slate-200" };
      case "CANCELLED":
        return { label: "Cancelado", cls: "bg-slate-50 text-slate-500 border-slate-200" };
      default:
        return { label: status, cls: "bg-slate-50 text-slate-600 border-slate-200" };
    }
  };

  const filteredTerminations = terminations.filter((t) => {
    const name = t.employment_contracts?.workers?.people?.full_name || "";
    return name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const totalPages = Math.ceil(filteredTerminations.length / pageSize);
  const paginatedTerminations = filteredTerminations.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
            <UserMinus size={16} />
            <span>Desligamentos</span>
            <ChevronRight size={14} />
            <span className="text-slate-900 font-medium">Processos</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 font-display tracking-tight">Desligamentos</h1>
          <p className="text-sm text-slate-500 mt-1">Cálculo de rescisão, aviso prévio e workflow de saída.</p>
        </div>
        
        <button 
          onClick={() => navigate('/desligamentos/novo')}
          className="btn-danger"
        >
          <UserMinus size={18} />
          <span>Iniciar Desligamento</span>
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input 
            type="text" 
            placeholder="Buscar ex-colaborador..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all"
          />
        </div>
      </div>

      {/* List */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
          </div>
        ) : filteredTerminations.length > 0 ? (
          <>
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-200">
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Colaborador</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Último Dia Trabalhado</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Valor Líquido</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedTerminations.map((term) => {
                  const name = term.employment_contracts?.workers?.people?.full_name || "Desconhecido";
                  return (
                    <tr key={term.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-sm shrink-0">
                            {name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">{name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm text-slate-600 tabular-nums">
                          {term.last_working_day
                            ? formatDate(term.last_working_day)
                            : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm text-slate-700 font-medium tabular-nums">
                          {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
                            Number(term.calculated_trct?.totais?.liquido ?? term.net_amount ?? 0)
                          )}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {(() => {
                          const badge = getStatusBadge(term.status);
                          return (
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {(term.status === "DRAFT" || term.status === "CALCULATED" || term.status === "SIMULATED") && (
                            <button
                              type="button"
                              onClick={() => handleApprove(term)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                              title="Efetivar Desligamento"
                            >
                              <CheckCircle2 size={15} /> Efetivar
                            </button>
                          )}
                          {term.status !== "PAID" && term.status !== "CLOSED" && (
                            <button
                              type="button"
                              onClick={() => navigate(`/desligamentos/novo?id=${term.id}`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                              title="Retomar / Editar Desligamento"
                            >
                              <Edit2 size={15} /> Retomar
                            </button>
                          )}
                          <button 
                            type="button"
                            onClick={() => setSelectedTRCT(term)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors cursor-pointer whitespace-nowrap"
                            title="Visualizar TRCT"
                          >
                            <FileText size={15} /> TRCT
                          </button>
                          {(term.status === "DRAFT" || term.status === "CALCULATED" || term.status === "SIMULATED") && (
                            <button
                              type="button"
                              onClick={() => handleDelete(term)}
                              className="inline-flex items-center justify-center p-1.5 text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors cursor-pointer"
                              title="Excluir Simulação"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filteredTerminations.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        </>
        ) : (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center mb-4">
              <UserMinus className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-medium text-slate-900 mb-1">Nenhum processo de desligamento encontrado</h3>
            <p className="text-slate-500 max-w-sm mb-6">
              {searchTerm 
                ? "Não encontramos nenhum desligamento correspondente à sua busca."
                : "Você ainda não possui processos de rescisão cadastrados."}
            </p>
          </div>
        )}
      </div>
      
      {selectedTRCT && (
        <TRCTViewer 
          termination={selectedTRCT} 
          onClose={() => setSelectedTRCT(null)} 
        />
      )}
    </div>
  );
}
