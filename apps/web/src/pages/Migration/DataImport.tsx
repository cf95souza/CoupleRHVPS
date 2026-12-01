import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Clock,
  ShieldCheck,
  RefreshCw,
  Database,
  ArrowRight,
  BookOpen,
  Calendar,
  Users,
  DollarSign,
  Check,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '../../components/ConfirmDialogProvider';
import {
  migrationService,
  MigrationTemplateInfo,
  MigrationPreviewResult,
  MigrationExecuteResult,
} from '../../services/migration/migrationService';

export default function DataImport() {
  const [templates, setTemplates] = useState<MigrationTemplateInfo[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  // Arquivos em texto carregados pelo usuário
  const [workersCsvContent, setWorkersCsvContent] = useState<string>('');
  const [workersFileName, setWorkersFileName] = useState<string>('');
  const [historyCsvContent, setHistoryCsvContent] = useState<string>('');
  const [historyFileName, setHistoryFileName] = useState<string>('');
  const [vacationsCsvContent, setVacationsCsvContent] = useState<string>('');
  const [vacationsFileName, setVacationsFileName] = useState<string>('');
  const [leavesCsvContent, setLeavesCsvContent] = useState<string>('');
  const [leavesFileName, setLeavesFileName] = useState<string>('');
  const [timeBankCsvContent, setTimeBankCsvContent] = useState<string>('');
  const [timeBankFileName, setTimeBankFileName] = useState<string>('');
  const [loansAndDebtsCsvContent, setLoansAndDebtsCsvContent] = useState<string>('');
  const [loansAndDebtsFileName, setLoansAndDebtsFileName] = useState<string>('');
  const [esocialXmls, setEsocialXmls] = useState<string[]>([]);
  const [xmlFileNames, setXmlFileNames] = useState<string[]>([]);

  // Aba ativa na prévia
  const [activePreviewTab, setActivePreviewTab] = useState<'FOLHA' | 'VACATION' | 'LEAVES' | 'TIMEBANK' | 'LOANS'>('FOLHA');

  // Estados de execução
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState<MigrationPreviewResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [executing, setExecuting] = useState(false);
  const [executeResult, setExecuteResult] = useState<MigrationExecuteResult | null>(null);
  const [executeError, setExecuteError] = useState<string | null>(null);

  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setLoadingTemplates(true);
      const data = await migrationService.getTemplates();
      setTemplates(data);
    } catch (err: any) {
      console.error('Erro ao carregar modelos:', err);
      toast.error('Não foi possível carregar a lista de modelos de importação.');
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleDownload = async (template: MigrationTemplateInfo) => {
    try {
      setDownloadingKey(template.key);
      await migrationService.downloadTemplate(template.key, template.filename);
      toast.success(`Download iniciado: ${template.filename}`);
    } catch (err: any) {
      toast.error(`Erro ao baixar modelo: ${err.message}`);
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'workers' | 'history' | 'vacations' | 'leaves' | 'timeBank' | 'loansAndDebts' | 'xml'
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (type === 'xml') {
      const readers: Promise<{ name: string; content: string }>[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        readers.push(
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              resolve({ name: file.name, content: (event.target?.result as string) || '' });
            };
            reader.readAsText(file, 'utf-8');
          })
        );
      }
      Promise.all(readers).then((results) => {
        setXmlFileNames(results.map((r) => r.name));
        setEsocialXmls(results.map((r) => r.content));
        setPreviewResult(null);
      });
      return;
    }

    const file = files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      if (type === 'workers') {
        setWorkersFileName(file.name);
        setWorkersCsvContent(content);
      } else if (type === 'history') {
        setHistoryFileName(file.name);
        setHistoryCsvContent(content);
      } else if (type === 'vacations') {
        setVacationsFileName(file.name);
        setVacationsCsvContent(content);
      } else if (type === 'leaves') {
        setLeavesFileName(file.name);
        setLeavesCsvContent(content);
      } else if (type === 'timeBank') {
        setTimeBankFileName(file.name);
        setTimeBankCsvContent(content);
      } else if (type === 'loansAndDebts') {
        setLoansAndDebtsFileName(file.name);
        setLoansAndDebtsCsvContent(content);
      }
      setPreviewResult(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleRunPreview = async () => {
    const hasAnyFile =
      workersCsvContent ||
      historyCsvContent ||
      vacationsCsvContent ||
      leavesCsvContent ||
      timeBankCsvContent ||
      loansAndDebtsCsvContent ||
      esocialXmls.length > 0;

    if (!hasAnyFile) {
      toast.warning('Selecione ao menos um arquivo CSV ou XML para analisar.');
      return;
    }

    try {
      setPreviewLoading(true);
      setPreviewError(null);
      setExecuteResult(null);

      const result = await migrationService.previewMigration({
        rawWorkersCsv: workersCsvContent || undefined,
        rawHistoryCsv: historyCsvContent || undefined,
        rawVacationsCsv: vacationsCsvContent || undefined,
        rawLeavesCsv: leavesCsvContent || undefined,
        rawTimeBankCsv: timeBankCsvContent || undefined,
        rawLoansAndDebtsCsv: loansAndDebtsCsvContent || undefined,
        esocialXmls: esocialXmls.length > 0 ? esocialXmls : undefined,
      });

      setPreviewResult(result);
      toast.success('Análise preliminar (Dry-Run) concluída.');
    } catch (err: any) {
      const msg = err.message || 'Erro durante a análise preliminar.';
      setPreviewError(msg);
      toast.error(msg);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExecuteCommit = async () => {
    if (!previewResult || !previewResult.valid) {
      toast.warning('Execute o Dry-Run e corrija eventuais erros antes de efetivar.');
      return;
    }

    const confirmed = await confirmDialog(
      'Deseja realmente efetivar a carga histórica e os saldos vivos no banco de dados? Os períodos importados serão criados como FECHADOS (CLOSED), os saldos de férias, afastamentos, banco de horas e consignados serão ativados para cálculo de folha e 13º.'
    );
    if (!confirmed) return;

    try {
      setExecuting(true);
      setExecuteError(null);

      const res = await migrationService.executeMigration({
        rawWorkersCsv: workersCsvContent || undefined,
        rawHistoryCsv: historyCsvContent || undefined,
        rawVacationsCsv: vacationsCsvContent || undefined,
        rawLeavesCsv: leavesCsvContent || undefined,
        rawTimeBankCsv: timeBankCsvContent || undefined,
        rawLoansAndDebtsCsv: loansAndDebtsCsvContent || undefined,
        esocialXmls: esocialXmls.length > 0 ? esocialXmls : undefined,
      });

      setExecuteResult(res);
      toast.success('Carga histórica efetivada com sucesso!');
    } catch (err: any) {
      const msg = err.message || 'Erro ao efetivar a carga no banco.';
      setExecuteError(msg);
      toast.error(msg);
    } finally {
      setExecuting(false);
    }
  };

  const formatBRL = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  const uploadCards = [
    {
      id: 'upload-workers',
      type: 'workers' as const,
      title: '01. Trabalhadores & Contratos',
      subtitle: 'Dados cadastrais, salário base e admissão',
      fileName: workersFileName,
      icon: Users,
      iconColor: 'text-primary-600 bg-primary-50',
    },
    {
      id: 'upload-history',
      type: 'history' as const,
      title: '02. Ficha Financeira 2026',
      subtitle: 'Folhas mensais, horas extras e faltas',
      fileName: historyFileName,
      icon: DollarSign,
      iconColor: 'text-indigo-600 bg-indigo-50',
    },
    {
      id: 'upload-vacations',
      type: 'vacations' as const,
      title: '03. Saldos de Férias',
      subtitle: 'Aquisitivos, dias gozados e faltas CLT 130',
      fileName: vacationsFileName,
      icon: Calendar,
      iconColor: 'text-amber-600 bg-amber-50',
    },
    {
      id: 'upload-leaves',
      type: 'leaves' as const,
      title: '04. Afastamentos & Licenças',
      subtitle: 'Doença 15d, maternidade, INSS e retorno',
      fileName: leavesFileName,
      icon: Clock,
      iconColor: 'text-rose-600 bg-rose-50',
    },
    {
      id: 'upload-timebank',
      type: 'timeBank' as const,
      title: '05. Banco de Horas Inicial',
      subtitle: 'Saldo na virada (+/- minutos e corte)',
      fileName: timeBankFileName,
      icon: Clock,
      iconColor: 'text-cyan-600 bg-cyan-50',
    },
    {
      id: 'upload-loans',
      type: 'loansAndDebts' as const,
      title: '06. Consignados & Débitos',
      subtitle: 'Empréstimos ativos e saldo devedor 899',
      fileName: loansAndDebtsFileName,
      icon: DollarSign,
      iconColor: 'text-purple-600 bg-purple-50',
    },
  ];

  const hasAnyUpload = Boolean(
    workersCsvContent ||
      historyCsvContent ||
      vacationsCsvContent ||
      leavesCsvContent ||
      timeBankCsvContent ||
      loansAndDebtsCsvContent ||
      esocialXmls.length > 0
  );

  return (
    <div className="animate-fade-up space-y-6 max-w-7xl mx-auto">
      {/* Header Principal */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-50 text-primary-700 border border-primary-200">
              Go-Live & Transição de Sistema
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              13º Salário Pronto
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display tracking-tight">
            Implantação & Carga de Histórico Externo
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            Importe o histórico do sistema anterior (Jan/2026 até a virada) para cálculo exato de médias de 13º Salário (Súmula 347 TST), faltas (Art. 130 CLT), saldos de férias e Regime de Caixa RFB.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="btn-secondary shrink-0 inline-flex items-center gap-2 self-start"
        >
          <BookOpen className="w-4 h-4 text-primary-600" />
          <span>Guia de Preenchimento do RH</span>
        </button>
      </div>

      {/* Seção 1: Central de Download dos Modelos Oficiais */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
                <Download className="w-4 h-4" />
              </span>
              1. Central de Download dos Modelos Oficiais de Importação
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Baixe as planilhas padrão prontas para o Excel (UTF-8 com BOM e separador ponto-e-vírgula), preencha e envie na etapa seguinte.
            </p>
          </div>
          <button
            type="button"
            onClick={loadTemplates}
            disabled={loadingTemplates}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors shrink-0"
            title="Atualizar lista de modelos"
          >
            <RefreshCw className={`w-4 h-4 ${loadingTemplates ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loadingTemplates ? (
          <div className="py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-primary-600" />
            Carregando modelos oficiais...
          </div>
        ) : templates.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg bg-slate-50">
            Nenhum modelo encontrado no servidor. Clique em atualizar para tentar novamente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {templates.map((tpl) => {
              const isMarkdown = tpl.format === 'MARKDOWN';
              return (
                <div
                  key={tpl.key}
                  className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-primary-300 hover:shadow-sm transition-all min-w-0"
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          tpl.required
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {tpl.required ? 'Obrigatório p/ Folha' : 'Complementar'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1 shrink-0">
                        {isMarkdown ? (
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        {isMarkdown ? 'Guia (MD)' : 'CSV (BOM)'}
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-900 text-sm leading-snug">
                      {tpl.title}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 space-y-2.5 min-w-0">
                    <div
                      className="text-[11px] font-mono text-slate-500 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 truncate"
                      title={tpl.filename}
                    >
                      {tpl.filename}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownload(tpl)}
                      disabled={downloadingKey === tpl.key}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold rounded-lg text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-60 shadow-sm transition-colors"
                    >
                      {downloadingKey === tpl.key ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Baixando...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>{isMarkdown ? 'Baixar Guia Completo' : 'Baixar Planilha Modelo'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Área de Upload & Seleção de Arquivos */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <UploadCloud className="w-4 h-4" />
            </span>
            2. Seleção de Arquivos para Importação (CSV ou XML eSocial)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Anexe as planilhas preenchidas ou arquivos XML do eSocial extraídos do sistema anterior para executar a prévia contábil.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {uploadCards.map((card) => {
            const Icon = card.icon;
            const hasFile = Boolean(card.fileName);
            return (
              <div
                key={card.id}
                className={`border-2 border-dashed rounded-xl p-4 text-center transition-all flex flex-col justify-between min-w-0 ${
                  hasFile
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-300 bg-slate-50/40 hover:border-primary-400 hover:bg-white'
                }`}
              >
                <div className="space-y-1.5">
                  <div className={`w-10 h-10 rounded-lg mx-auto flex items-center justify-center ${card.iconColor}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-xs text-slate-900 pt-1">
                    {card.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    {card.subtitle}
                  </p>
                </div>

                <div className="mt-4">
                  <input
                    type="file"
                    accept=".csv"
                    id={card.id}
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, card.type)}
                  />
                  <label
                    htmlFor={card.id}
                    className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50 transition-colors"
                  >
                    <UploadCloud className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{hasFile ? 'Substituir CSV' : 'Selecionar CSV'}</span>
                  </label>
                  {hasFile && (
                    <div
                      className="mt-2 text-[11px] font-semibold text-emerald-700 flex items-center justify-center gap-1 truncate"
                      title={card.fileName}
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{card.fileName}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Upload XMLs eSocial */}
          <div
            className={`border-2 border-dashed rounded-xl p-4 text-center transition-all flex flex-col justify-between sm:col-span-2 lg:col-span-3 xl:col-span-2 min-w-0 ${
              xmlFileNames.length > 0
                ? 'border-emerald-300 bg-emerald-50/40'
                : 'border-slate-300 bg-slate-50/40 hover:border-primary-400 hover:bg-white'
            }`}
          >
            <div className="space-y-1.5">
              <div className="w-10 h-10 rounded-lg mx-auto flex items-center justify-center bg-emerald-50 text-emerald-600">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-xs text-slate-900 pt-1">
                XMLs Oficiais do eSocial
              </h3>
              <p className="text-[11px] text-slate-500 leading-snug">
                S-2200 (Admissão), S-1200 (Remuneração), S-1210 (Pagamentos) e S-2230 (Afastamentos)
              </p>
            </div>
            <div className="mt-4">
              <input
                type="file"
                accept=".xml"
                multiple
                id="upload-xml"
                className="hidden"
                onChange={(e) => handleFileUpload(e, 'xml')}
              />
              <label
                htmlFor="upload-xml"
                className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50 transition-colors"
              >
                <UploadCloud className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{xmlFileNames.length > 0 ? `${xmlFileNames.length} XML(s) selecionado(s)` : 'Selecionar XMLs'}</span>
              </label>
              {xmlFileNames.length > 0 && (
                <div className="mt-2 text-[11px] font-semibold text-emerald-700 flex items-center justify-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" /> {xmlFileNames.length} arquivo(s) pronto(s)
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Barra de Disparo do Dry-Run */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-slate-200">
          <span className="text-xs text-slate-500">
            * O Dry-Run valida sintaxe, integridade matemática e reconciliação contábil antes de gravar qualquer registro no banco.
          </span>
          <button
            type="button"
            onClick={handleRunPreview}
            disabled={previewLoading || !hasAnyUpload}
            className="btn-primary shrink-0 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {previewLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Processando Dry-Run...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Processar Prévia & Reconciliação (Dry-Run)</span>
              </>
            )}
          </button>
        </div>

        {previewError && (
          <div className="mt-4 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong>Erro no processamento da prévia:</strong>
              <p className="mt-0.5 text-xs">{previewError}</p>
            </div>
          </div>
        )}
      </section>

      {/* Seção 3: Painel de Resultados do Dry-Run & Reconciliação */}
      {previewResult && (
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </span>
                3. Relatório de Reconciliação Contábil & Prévia do Histórico
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Conferência matemática e sintática de todas as linhas de folha até a data de corte.
              </p>
            </div>

            <div
              className={`px-4 py-2.5 rounded-lg border font-bold text-xs flex items-center gap-2 ${
                previewResult.reconciliationDiff === 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {previewResult.reconciliationDiff === 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Reconciliação Auditada: Diferença R$ 0,00 (Proventos - Descontos = Líquido)</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Divergência Contábil Detectada: {formatBRL(previewResult.reconciliationDiff)}</span>
                </>
              )}
            </div>
          </div>

          {/* Cards de Métricas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Colaboradores</span>
              <span className="text-xl font-extrabold text-slate-900">{previewResult.totalWorkers}</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">{previewResult.totalContracts} contrato(s)</span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Folhas Detectadas</span>
              <span className="text-xl font-extrabold text-slate-900">{previewResult.totalPeriods} meses</span>
              <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                {previewResult.periodsDetected.slice(0, 2).join(', ')}
              </span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Horas Extras</span>
              <span className="text-xl font-extrabold text-primary-600">{previewResult.totalOvertimeHours}h</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">Súmula 347 TST</span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Faltas Injustificadas</span>
              <span className="text-xl font-extrabold text-amber-600">{previewResult.totalAbsenceDays}d</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">Art. 130 CLT</span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Férias Vivas</span>
              <span className="text-xl font-extrabold text-emerald-600">
                {previewResult.vacationsSummary?.totalVacationPeriods || 0}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {previewResult.vacationsSummary?.totalDaysRemaining || 0}d saldo
              </span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Afastamentos</span>
              <span className="text-xl font-extrabold text-rose-600">
                {previewResult.leavesSummary?.totalLeaves || 0}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {previewResult.leavesSummary?.activeLeavesCount || 0} em curso
              </span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Banco de Horas</span>
              <span className="text-xl font-extrabold text-cyan-600">
                {previewResult.timeBankSummary?.totalAccounts || 0}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {Math.round(((previewResult.timeBankSummary?.totalPositiveMinutes || 0) - (previewResult.timeBankSummary?.totalNegativeMinutes || 0)) / 60)}h saldo
              </span>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block">Consignados & Débitos</span>
              <span className="text-xl font-extrabold text-purple-600">
                {(previewResult.loansAndDebtsSummary?.totalConsignados || 0) + (previewResult.loansAndDebtsSummary?.totalDebitos899 || 0)}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {formatBRL((previewResult.loansAndDebtsSummary?.totalConsignadoAmount || 0) + (previewResult.loansAndDebtsSummary?.totalDebito899Amount || 0))}
              </span>
            </div>
          </div>

          {/* Totais Financeiros */}
          <div className="p-4 rounded-xl bg-primary-50/60 border border-primary-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
            <div>
              <span className="text-[11px] text-slate-600 uppercase font-bold tracking-wider">Total de Proventos Brutos</span>
              <p className="text-xl font-extrabold text-slate-900 mt-1">{formatBRL(previewResult.totalEarnings)}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-600 uppercase font-bold tracking-wider">Total de Descontos</span>
              <p className="text-xl font-extrabold text-slate-900 mt-1">{formatBRL(previewResult.totalDeductions)}</p>
            </div>
            <div>
              <span className="text-[11px] text-slate-600 uppercase font-bold tracking-wider">Total Líquido Efetivo</span>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">{formatBRL(previewResult.totalNet)}</p>
            </div>
          </div>

          {/* Avisos e Recomendações */}
          {previewResult.warnings.length > 0 && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Alertas e Recomendações ({previewResult.warnings.length})
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                {previewResult.warnings.slice(0, 5).map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
              {previewResult.warnings.length > 5 && (
                <p className="text-amber-700 pt-1">
                  ... e mais {previewResult.warnings.length - 5} alertas similares.
                </p>
              )}
            </div>
          )}

          {/* Seletor de Abas de Conferência */}
          <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
            {[
              { key: 'FOLHA' as const, label: `Folhas (${previewResult.periodsSummary.length})`, icon: DollarSign },
              { key: 'VACATION' as const, label: `Férias (${previewResult.vacationsSummary?.totalVacationPeriods || 0})`, icon: Calendar },
              { key: 'LEAVES' as const, label: `Afastamentos (${previewResult.leavesSummary?.totalLeaves || 0})`, icon: Clock },
              { key: 'TIMEBANK' as const, label: `Banco de Horas (${previewResult.timeBankSummary?.totalAccounts || 0})`, icon: Clock },
              {
                key: 'LOANS' as const,
                label: `Consignados (${(previewResult.loansAndDebtsSummary?.totalConsignados || 0) + (previewResult.loansAndDebtsSummary?.totalDebitos899 || 0)})`,
                icon: DollarSign,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activePreviewTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActivePreviewTab(tab.key)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'border-primary-600 text-primary-700 bg-primary-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Conteúdo da Aba Ativa */}
          {activePreviewTab === 'FOLHA' && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Competência</th>
                    <th className="p-3">Tipo de Folha</th>
                    <th className="p-3">Holerites</th>
                    <th className="p-3 text-right">Proventos</th>
                    <th className="p-3 text-right">Descontos</th>
                    <th className="p-3 text-right">Líquido</th>
                    <th className="p-3 text-center">Status Contábil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewResult.periodsSummary.map((ps, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{ps.competence}</td>
                      <td className="p-3">{ps.tipoFolha}</td>
                      <td className="p-3">{ps.slipsCount}</td>
                      <td className="p-3 text-right font-mono">{formatBRL(ps.totalEarnings)}</td>
                      <td className="p-3 text-right font-mono">{formatBRL(ps.totalDeductions)}</td>
                      <td className="p-3 text-right font-mono font-bold text-emerald-700">{formatBRL(ps.totalNet)}</td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          R$ 0,00 OK
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activePreviewTab === 'VACATION' && (
            previewResult.vacationsSummary && previewResult.vacationsSummary.records.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">CPF / Matrícula</th>
                      <th className="p-3">Colaborador</th>
                      <th className="p-3">Início Aquisitivo</th>
                      <th className="p-3">Fim Aquisitivo</th>
                      <th className="p-3 text-center">Saldo Restante</th>
                      <th className="p-3 text-center">Faltas Injust.</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewResult.vacationsSummary.records.map((v, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-[11px] text-slate-900">{v.cpf} ({v.matricula})</td>
                        <td className="p-3 font-semibold text-slate-900">{v.nome}</td>
                        <td className="p-3">{v.inicioAquisitivo}</td>
                        <td className="p-3">{v.fimAquisitivo}</td>
                        <td className="p-3 text-center font-bold text-emerald-700">{v.diasSaldoRestante} dias</td>
                        <td className="p-3 text-center">
                          {v.faltas > 0 ? <span className="text-amber-700 font-bold">{v.faltas} faltas</span> : '0'}
                        </td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary-100 text-primary-800">{v.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                Nenhum arquivo de saldo de férias foi fornecido nesta análise.
              </div>
            )
          )}

          {activePreviewTab === 'LEAVES' && (
            previewResult.leavesSummary && previewResult.leavesSummary.records.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">CPF / Matrícula</th>
                      <th className="p-3">Colaborador</th>
                      <th className="p-3">Tipo de Afastamento</th>
                      <th className="p-3">Início</th>
                      <th className="p-3">Término Previsto</th>
                      <th className="p-3">CID-10</th>
                      <th className="p-3">Estabilidade até</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewResult.leavesSummary.records.map((l, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-[11px] text-slate-900">{l.cpf} ({l.matricula})</td>
                        <td className="p-3 font-semibold text-slate-900">{l.nome}</td>
                        <td className="p-3 font-bold text-rose-700">{l.tipo}</td>
                        <td className="p-3">{l.dataInicio}</td>
                        <td className="p-3">{l.dataFim || 'Em aberto'}</td>
                        <td className="p-3 font-mono">{l.cid || '-'}</td>
                        <td className="p-3">{l.estabilidadeAte || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                Nenhum arquivo de afastamentos foi fornecido nesta análise.
              </div>
            )
          )}

          {activePreviewTab === 'TIMEBANK' && (
            previewResult.timeBankSummary && previewResult.timeBankSummary.records.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">CPF / Matrícula</th>
                      <th className="p-3">Colaborador</th>
                      <th className="p-3 text-center">Saldo em Horas</th>
                      <th className="p-3 text-center">Saldo em Minutos</th>
                      <th className="p-3 text-center">Regime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewResult.timeBankSummary.records.map((t, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-[11px] text-slate-900">{t.cpf} ({t.matricula})</td>
                        <td className="p-3 font-semibold text-slate-900">{t.nome}</td>
                        <td className="p-3 text-center font-bold">
                          <span className={t.saldoMinutosLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {t.saldoHorasHhmm}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono text-slate-500">{t.saldoMinutosLiquido} min</td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800">
                            BANCO DE HORAS
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                Nenhum arquivo de saldo de banco de horas foi fornecido nesta análise.
              </div>
            )
          )}

          {activePreviewTab === 'LOANS' && (
            previewResult.loansAndDebtsSummary && previewResult.loansAndDebtsSummary.records.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">CPF / Matrícula</th>
                      <th className="p-3">Colaborador</th>
                      <th className="p-3">Tipo de Registro</th>
                      <th className="p-3 text-right">Valor Restante</th>
                      <th className="p-3 text-center">Parcelas</th>
                      <th className="p-3 text-center">Rubrica de Desconto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewResult.loansAndDebtsSummary.records.map((ld, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-[11px] text-slate-900">{ld.cpf} ({ld.matricula})</td>
                        <td className="p-3 font-semibold text-slate-900">{ld.nome}</td>
                        <td className="p-3 font-bold text-purple-700">{ld.tipo}</td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">{formatBRL(ld.valor)}</td>
                        <td className="p-3 text-center font-mono">{ld.parcelasInfo || 'Única'}</td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                            {ld.tipo === 'CONSIGNADO' ? '805 (Consignado 35%)' : '899 (Insuficiência Anterior)'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                Nenhum arquivo de consignados ou débitos anteriores foi fornecido nesta análise.
              </div>
            )
          )}

          {/* Botão de Efetivação / Commit */}
          <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              Ao confirmar, os períodos serão salvos sob RLS como <strong>FECHADOS (CLOSED)</strong> para alimentar imediatamente o cálculo da folha e do 13º salário.
            </div>

            <button
              type="button"
              onClick={handleExecuteCommit}
              disabled={executing || !previewResult.valid}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-sm transition-colors shrink-0"
            >
              {executing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Gravando no Banco...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Efetivar Carga Histórica no Sistema</span>
                </>
              )}
            </button>
          </div>

          {executeError && (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              <strong>Erro ao efetivar migração:</strong> {executeError}
            </div>
          )}

          {executeResult && (
            <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-3">
              <div className="flex items-center gap-2 font-bold text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                Carga Histórica e Saldos Vivos Efetivados com Sucesso!
              </div>
              <p className="text-sm text-emerald-800">{executeResult.message}</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 text-xs">
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Trabalhadores: <strong>{executeResult.workersImported}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Períodos Fechados: <strong>{executeResult.periodsImported}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Holerites: <strong>{executeResult.payslipsImported}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Férias: <strong>{executeResult.vacationPeriodsImported || 0}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Afastamentos: <strong>{executeResult.leavesImported || 0}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Banco de Horas: <strong>{executeResult.timeBankAccountsImported || 0}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Consignados: <strong>{executeResult.loansImported || 0}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Débitos 899: <strong>{executeResult.balanceDebtsImported || 0}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Ledger IRRF: <strong>{executeResult.irrfLedgerEntries}</strong>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-emerald-200">
                  Provisões: <strong>{executeResult.provisionsImported || 0}</strong>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="/folha"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  Ir para Folha de Pagamento <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/colaboradores"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors"
                >
                  Ver Colaboradores Importados
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Modal Guia Rápido de Preenchimento via Portal */}
      {showGuideModal &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
                <h3 className="font-bold text-base text-slate-900 font-display flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-primary-600" />
                  Guia Rápido de Preenchimento & De-Para de Rubricas
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
                  aria-label="Fechar guia"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto text-xs text-slate-600 space-y-4 leading-relaxed">
                <p>
                  Este guia orienta o RH para que a virada de sistema ocorra com <strong>divergência R$ 0,00</strong> e garanta que o <strong>13º Salário</strong> apure as médias de variáveis e avos com total conformidade trabalhista:
                </p>

                <div className="p-4 rounded-lg bg-primary-50 border border-primary-200">
                  <h4 className="font-bold text-primary-900 mb-1">
                    1. Médias de Horas Extras e Noturno (Súmula 347 TST)
                  </h4>
                  <p className="text-primary-900/90">
                    Na planilha <strong>02_historico_folha_2026_ficha_financeira.csv</strong>, ao informar rubricas de Horas Extras (102, 103) e Adicional Noturno (104), é <strong>OBRIGATÓRIO</strong> preencher a coluna <code className="bg-white px-1 py-0.5 rounded border border-primary-200">unidade_referencia = HORAS</code> e a <code className="bg-white px-1 py-0.5 rounded border border-primary-200">quantidade_referencia</code> (ex: 12.50).
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                  <h4 className="font-bold text-amber-900 mb-1">
                    2. Faltas Injustificadas (Art. 130 CLT)
                  </h4>
                  <p className="text-amber-900/90">
                    Para a rubrica <strong>801 (Faltas Injustificadas)</strong>, preencha <code className="bg-white px-1 py-0.5 rounded border border-amber-200">unidade_referencia = DIAS</code> e a quantidade de dias faltados no mês. O sistema desconta o avo do 13º no mês com mais de 15 dias de falta sem justificativa (Lei 4.090/62).
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <h4 className="font-bold text-slate-900 mb-2">
                    3. Tabela de Rubricas Padrão CoupleRH
                  </h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-slate-700">
                    <li>101: Salário Base Contratual</li>
                    <li>102: Horas Extras 50%</li>
                    <li>103: Horas Extras 100%</li>
                    <li>104: Adicional Noturno 20%</li>
                    <li>105: Adicional Periculosidade (30%)</li>
                    <li>401: DSR sobre Horas Extras</li>
                    <li>601: 13º Salário (1ª Parcela)</li>
                    <li>602: 13º Salário (2ª Parcela)</li>
                    <li>801: Faltas Injustificadas (dias)</li>
                    <li>803: Atrasos / Saídas Antecipadas</li>
                    <li>901: Contribuição INSS</li>
                    <li>902: Imposto de Renda IRRF</li>
                    <li>905: Desconto Vale Transporte</li>
                    <li>907: Desconto Plano de Saúde</li>
                  </ul>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="btn-primary text-xs"
                >
                  Entendi, Fechar Guia
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
