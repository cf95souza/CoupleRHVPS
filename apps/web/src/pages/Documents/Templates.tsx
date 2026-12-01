import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Plus,
  FileText,
  Edit3,
  Trash2,
  Loader2,
  X,
  Save,
  Tag,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/apiClient";
import { Pagination } from "../../components/Pagination";
import { confirmDialog } from "../../components/ConfirmDialogProvider";

type TemplateCategory = "CONTRACT" | "POLICY" | "AGREEMENT" | "DECLARATION" | "OTHER";

interface DocumentTemplate {
  id: string;
  title: string;
  category: TemplateCategory | string;
  version: number;
  content?: string | null;
  variables?: string[] | null;
  updated_at: string;
  is_active: boolean;
}

const CATEGORY_OPTIONS: { value: TemplateCategory; label: string }[] = [
  { value: "CONTRACT", label: "Contrato" },
  { value: "AGREEMENT", label: "Acordo" },
  { value: "DECLARATION", label: "Declaração" },
  { value: "POLICY", label: "Política" },
  { value: "OTHER", label: "Outros" },
];

const SUGGESTED_VARIABLES: { key: string; label: string }[] = [
  { key: "colaborador_nome", label: "Nome do Colaborador" },
  { key: "colaborador_cpf", label: "CPF" },
  { key: "cargo", label: "Cargo" },
  { key: "salario_base", label: "Salário Base" },
  { key: "data_admissao", label: "Data de Admissão" },
  { key: "empresa_razao_social", label: "Razão Social" },
  { key: "empresa_cnpj", label: "CNPJ" },
  { key: "jornada_semanal", label: "Jornada Semanal" },
];

function extractVariablesFromContent(content: string): string[] {
  const matches = content.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const clean = m.replace(/^\{\{\s*|\s*\}\}$/g, "").trim();
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export default function Templates() {
  const [searchTerm, setSearchTerm] = useState("");
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Estado do Modal Criar / Editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<DocumentTemplate | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState<TemplateCategory>("CONTRACT");
  const [formVersion, setFormVersion] = useState<number>(1);
  const [formContent, setFormContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from("document_templates")
        .select("*")
        .is("deleted_at", null)
        .order("title", { ascending: true });

      if (error) {
        throw error;
      }

      setTemplates((data as DocumentTemplate[]) || []);
    } catch (err: any) {
      console.error("Erro ao carregar modelos de documentos:", err);
      setErrorMsg(err?.message || "Não foi possível carregar os modelos de documentos.");
    } finally {
      setLoading(false);
    }
  };

  const getCategoryName = (cat: string) => {
    switch (cat) {
      case "CONTRACT":
        return "Contrato";
      case "POLICY":
        return "Política";
      case "AGREEMENT":
        return "Acordo";
      case "DECLARATION":
        return "Declaração";
      default:
        return "Outros";
    }
  };

  const getCategoryBadgeClass = (cat: string) => {
    switch (cat) {
      case "CONTRACT":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "AGREEMENT":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "DECLARATION":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "POLICY":
        return "bg-amber-50 text-amber-800 border-amber-200";
      default:
        return "bg-slate-100 text-slate-600 border-slate-200";
    }
  };

  const openCreateModal = () => {
    setEditingTemplate(null);
    setFormTitle("");
    setFormCategory("CONTRACT");
    setFormVersion(1);
    setFormContent("");
    setIsModalOpen(true);
  };

  const openEditModal = (template: DocumentTemplate) => {
    setEditingTemplate(template);
    setFormTitle(template.title || "");
    const validCat = CATEGORY_OPTIONS.some((c) => c.value === template.category)
      ? (template.category as TemplateCategory)
      : "OTHER";
    setFormCategory(validCat);
    setFormVersion(Number(template.version) || 1);
    setFormContent(template.content || "");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setEditingTemplate(null);
  };

  const handleInsertVariable = (variableKey: string) => {
    const token = `{{${variableKey}}}`;
    const el = contentTextareaRef.current;

    if (el) {
      const start = el.selectionStart ?? formContent.length;
      const end = el.selectionEnd ?? formContent.length;
      const updated = formContent.slice(0, start) + token + formContent.slice(end);
      setFormContent(updated);
      requestAnimationFrame(() => {
        el.focus();
        const nextPos = start + token.length;
        el.setSelectionRange(nextPos, nextPos);
      });
    } else {
      setFormContent((prev) => (prev ? `${prev} ${token}` : token));
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formTitle.trim()) {
      toast.error("Informe o título do modelo de documento.");
      return;
    }

    if (!formContent.trim()) {
      toast.error("Informe o conteúdo/minuta do modelo.");
      return;
    }

    const parsedVersion = Math.max(1, Math.floor(Number(formVersion) || 1));
    const extractedVars = extractVariablesFromContent(formContent);

    setSaving(true);
    try {
      if (editingTemplate) {
        const { error } = await supabase
          .from("document_templates")
          .update({
            title: formTitle.trim(),
            category: formCategory,
            version: parsedVersion,
            content: formContent.trim(),
            variables: extractedVars,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingTemplate.id);

        if (error) throw error;
        toast.success("Modelo de documento atualizado com sucesso!");
      } else {
        const { error } = await supabase.from("document_templates").insert({
          title: formTitle.trim(),
          category: formCategory,
          version: parsedVersion,
          content: formContent.trim(),
          variables: extractedVars,
          is_active: true,
        });

        if (error) throw error;
        toast.success("Modelo de documento criado com sucesso!");
      }

      setIsModalOpen(false);
      setEditingTemplate(null);
      await fetchTemplates();
    } catch (err: any) {
      console.error("Erro ao salvar modelo de documento:", err);
      toast.error(err?.message || "Erro ao salvar modelo de documento.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (template: DocumentTemplate) => {
    const confirmed = await confirmDialog(
      `Deseja realmente excluir o modelo "${template.title}"? Ele será removido da listagem de modelos ativos.`
    );
    if (!confirmed) return;

    setDeletingId(template.id);
    try {
      const { error } = await supabase
        .from("document_templates")
        .update({
          deleted_at: new Date().toISOString(),
          is_active: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", template.id);

      if (error) throw error;

      toast.success("Modelo de documento excluído com sucesso.");
      await fetchTemplates();
    } catch (err: any) {
      console.error("Erro ao excluir modelo de documento:", err);
      toast.error(err?.message || "Não foi possível excluir o modelo.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredTemplates = templates.filter((t) =>
    t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    getCategoryName(t.category).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredTemplates.length / pageSize);
  const paginatedTemplates = filteredTemplates.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">
            Modelos de Documentos
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gerencie os templates base para a geração automática de PDFs
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="bg-primary-600 hover:bg-primary-700 text-white font-semibold px-4 py-2.5 rounded-lg shadow-sm text-sm flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Plus size={18} />
          <span>Novo Modelo</span>
        </button>
      </div>

      <div className="panel-flush">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative w-full md:w-96">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Buscar template por título ou categoria..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all text-sm text-slate-900"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <span className="text-xs font-medium text-slate-500">
            {filteredTemplates.length} {filteredTemplates.length === 1 ? "modelo ativo" : "modelos ativos"}
          </span>
        </div>

        <div className="overflow-x-auto min-h-[300px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                <th className="px-6 py-4">Título do Documento</th>
                <th className="px-6 py-4">Categoria</th>
                <th className="px-6 py-4">Versão Atual</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary-500 mb-2" />
                    Carregando modelos...
                  </td>
                </tr>
              ) : errorMsg ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center">
                    <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-900">
                      Erro ao carregar modelos de documentos
                    </p>
                    <p className="text-xs text-slate-500 mt-1">{errorMsg}</p>
                    <button
                      type="button"
                      onClick={fetchTemplates}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-md shadow-sm transition-colors cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      Tentar novamente
                    </button>
                  </td>
                </tr>
              ) : filteredTemplates.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-500 font-bold">
                    Nenhum template encontrado.
                  </td>
                </tr>
              ) : (
                paginatedTemplates.map((template) => (
                  <tr
                    key={template.id}
                    className="hover:bg-slate-50 transition-colors group"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 border border-indigo-100 shrink-0">
                          <FileText size={20} />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 font-display">
                            {template.title}
                          </p>
                          <p className="text-[10px] uppercase tracking-widest text-slate-500 mt-1 font-bold">
                            Atualizado em{" "}
                            {new Date(template.updated_at).toLocaleDateString("pt-BR")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${getCategoryBadgeClass(
                          template.category
                        )}`}
                      >
                        {getCategoryName(template.category)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700">
                        v{template.version}.0
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(template)}
                          className="text-slate-500 hover:text-primary-600 p-1.5 rounded-lg hover:bg-primary-50 transition-colors cursor-pointer"
                          title="Editar Template"
                        >
                          <Edit3 size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(template)}
                          disabled={deletingId === template.id}
                          className="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                          title="Excluir Template"
                        >
                          {deletingId === template.id ? (
                            <Loader2 size={18} className="animate-spin" />
                          ) : (
                            <Trash2 size={18} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && !errorMsg && filteredTemplates.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filteredTemplates.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
      </div>

      {/* Modal Criar / Editar Modelo de Documento (Portal em document.body) */}
      {isModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
              {/* Cabeçalho */}
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-primary-100 text-primary-600 flex items-center justify-center shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-slate-900 font-display truncate">
                      {editingTemplate
                        ? "Editar Modelo de Documento"
                        : "Novo Modelo de Documento"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Configure título, categoria, versão e minuta com variáveis dinâmicas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Fechar modal"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Formulário */}
              <form
                onSubmit={handleSaveTemplate}
                className="flex-1 overflow-y-auto p-6 space-y-5"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Título do Modelo *
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex: Termo de Responsabilidade de Equipamentos"
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Categoria *
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as TemplateCategory)}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                      required
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Versão *
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={formVersion}
                        onChange={(e) =>
                          setFormVersion(Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                        required
                      />
                      {editingTemplate && (
                        <button
                          type="button"
                          onClick={() => setFormVersion((v) => v + 1)}
                          className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-md whitespace-nowrap transition-colors cursor-pointer"
                          title="Incrementar versão"
                        >
                          +1 versão
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Variáveis Dinâmicas */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Tag size={13} className="text-primary-600" />
                      Variáveis Disponíveis (clique para inserir)
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5 p-3 bg-slate-50 border border-slate-200 rounded-md">
                    {SUGGESTED_VARIABLES.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => handleInsertVariable(v.key)}
                        className="px-2.5 py-1 text-[11px] font-mono font-semibold bg-white hover:bg-primary-50 text-slate-700 hover:text-primary-700 border border-slate-200 hover:border-primary-200 rounded transition-colors cursor-pointer"
                        title={`Inserir {{${v.key}}} (${v.label})`}
                      >
                        {`{{${v.key}}}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Conteúdo da Minuta */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Conteúdo / Minuta do Documento *
                  </label>
                  <textarea
                    ref={contentTextareaRef}
                    value={formContent}
                    onChange={(e) => setFormContent(e.target.value)}
                    rows={8}
                    placeholder="Redija o texto do documento utilizando variáveis dinâmicas como {{colaborador_nome}}, {{colaborador_cpf}}, {{salario_base}}..."
                    className="w-full p-3.5 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors leading-relaxed"
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Variáveis detectadas automaticamente:{" "}
                    {extractVariablesFromContent(formContent).length > 0
                      ? extractVariablesFromContent(formContent).join(", ")
                      : "nenhuma"}
                  </p>
                </div>

                {/* Rodapé */}
                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-md shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    <span>
                      {saving
                        ? "Salvando..."
                        : editingTemplate
                        ? "Salvar Alterações"
                        : "Criar Modelo"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
