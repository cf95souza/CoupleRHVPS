import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Edit2, Calculator, Calendar, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '../../../lib/apiClient';
import { formatDate } from '../../../lib/dateUtils';
import { Pagination } from '../../../components/Pagination';

interface LegalVersion {
  id: string;
  code?: string;
  description?: string;
  version_name?: string;
  valid_from: string;
  valid_to: string | null;
  source?: string;
  is_active?: boolean;
}

export default function LegalTablesList() {
  const [versions, setVersions] = useState<LegalVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    fetchVersions();
  }, []);

  async function fetchVersions() {
    try {
      const { data, error } = await supabase
        .from('legal_versions')
        .select('*')
        .order('valid_from', { ascending: false });

      if (error) throw error;
      setVersions(data || []);
    } catch (error) {
      console.error('Error fetching legal versions:', error);
    } finally {
      setLoading(false);
    }
  }

  const filteredVersions = searchTerm.trim()
    ? versions.filter((v) => {
        const q = searchTerm.trim().toLowerCase();
        const code = (v.code || v.version_name || '').toLowerCase();
        const desc = (v.description || v.source || '').toLowerCase();
        return code.includes(q) || desc.includes(q) || (v.valid_from || '').includes(q);
      })
    : versions;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display flex items-center gap-2">
            <Calculator className="text-primary-500" />
            Parâmetros Legais
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestão de versões de tabelas INSS, IRRF, FGTS e outros parâmetros CLT utilizados pelo motor de folha
          </p>
        </div>
        <Link to="/configuracoes/tabelas-legais/nova" className="btn-primary">
          <Plus size={18} />
          <span>Nova Versão</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Buscar versão legal (ex: LEGAL_2026, 2026, Lei 15.270)..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all"
          />
        </div>
      </div>

      {/* List */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center p-8">
            <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : filteredVersions.length === 0 ? (
          <div className="text-center p-12 bg-slate-50 rounded-lg border border-slate-200">
            <Calculator size={48} className="mx-auto text-slate-400 mb-4" />
            <h3 className="text-lg font-bold text-slate-900">Nenhuma versão encontrada</h3>
            <p className="text-slate-500 mt-2 mb-6">
              {searchTerm.trim()
                ? `Nenhum resultado para "${searchTerm}".`
                : 'Comece cadastrando os parâmetros legais vigentes.'}
            </p>
            {!searchTerm.trim() && (
              <Link to="/configuracoes/tabelas-legais/nova" className="btn-primary inline-flex">
                <Plus size={18} />
                <span>Cadastrar Versão</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                  <th className="px-6 py-4">Versão</th>
                  <th className="px-6 py-4">Vigência</th>
                  <th className="px-6 py-4">Descrição / Fonte</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredVersions
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((version) => {
                    const codeLabel = version.code || version.version_name || 'Sem código';
                    const descLabel = version.description || version.source || '-';
                    const isActive = version.is_active !== false;

                    return (
                      <tr key={version.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold font-mono text-slate-900">{codeLabel}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2 text-sm text-slate-600">
                            <Calendar size={14} className="text-slate-400" />
                            {formatDate(version.valid_from)}
                            {version.valid_to ? ` até ${formatDate(version.valid_to)}` : ' em diante'}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-600 max-w-md">
                          {descLabel}
                        </td>
                        <td className="px-6 py-4">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 size={12} />
                              Ativa
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                              <XCircle size={12} />
                              Inativa
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-2">
                            <Link
                              to={`/configuracoes/tabelas-legais/${version.id}`}
                              className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                              title="Visualizar e editar parâmetros desta versão"
                            >
                              <Edit2 size={18} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filteredVersions.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredVersions.length / pageSize)}
            pageSize={pageSize}
            totalItems={filteredVersions.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
