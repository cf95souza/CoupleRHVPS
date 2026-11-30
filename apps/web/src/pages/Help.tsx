import React, { useState, useMemo } from 'react';
import { 
  BookOpen, 
  Search, 
  Building2, 
  Users, 
  Watch, 
  Calculator, 
  ShieldCheck, 
  Network, 
  FolderLock, 
  CheckCircle2, 
  ChevronRight, 
  ChevronDown, 
  HelpCircle, 
  FileText, 
  ArrowRight, 
  Lightbulb, 
  ExternalLink,
  LifeBuoy,
  Sparkles,
  PlayCircle,
  BookMarked
} from 'lucide-react';

interface PlaybookStep {
  title: string;
  description: string;
  route?: string;
}

interface Playbook {
  id: string;
  title: string;
  category: string;
  duration: string;
  summary: string;
  steps: PlaybookStep[];
}

interface FaqItem {
  question: string;
  answer: string;
  tags: string[];
}

const PLAYBOOKS: Playbook[] = [
  {
    id: 'fechamento-folha',
    title: 'Fechamento Mensal da Folha de Pagamento',
    category: 'Folha',
    duration: '4 Passos • 15 min',
    summary: 'Roteiro sequencial para conciliar eventos variáveis, rodar o cálculo com encargos tributários e emitir os holerites.',
    steps: [
      {
        title: '1. Fechamento de Ponto e Lançamentos Variáveis',
        description: 'Verifique se todas as batidas e espelhos de ponto foram aprovados. Acesse Folha > Lançamentos Variáveis para conferir horas extras, faltas, adicionais noturnos e comissões.',
        route: '/folha?tab=lancamentos',
      },
      {
        title: '2. Execução do Motor de Cálculo',
        description: 'Acesse Folha > Motor de Cálculo. Selecione a competência (mês/ano) e clique em "Calcular Folha". O motor apurará as bases de INSS progressivo, IRRF simplificado/deduções e FGTS automaticamente.',
        route: '/folha?tab=processamento',
      },
      {
        title: '3. Auditoria Analítica e Relatórios',
        description: 'Vá para a aba Relatórios Analíticos para conferir o resumo por Centro de Custo, totais líquidos e encargos patronais (INSS Empresa + RAT + FAP + Terceiros).',
        route: '/folha?tab=relatorios',
      },
      {
        title: '4. Publicação de Holerites e Transmissão S-1200',
        description: 'Publique os holerites no Portal do Colaborador e envie o lote de remunerações S-1200 e fechamento S-1299 no módulo de Exportações & Integrações.',
        route: '/folha?tab=holerites',
      },
    ],
  },
  {
    id: 'admissao-digital',
    title: 'Admissão Digital Self-Service de Candidatos',
    category: 'Colaboradores',
    duration: '3 Passos • 10 min',
    summary: 'Como gerar convites com link criptografado para o candidato preencher dados e enviar documentos com validação por OCR.',
    steps: [
      {
        title: '1. Geração do Convite de Admissão',
        description: 'Acesse Colaboradores & Admissão > Admissão Digital e clique em "Novo Convite de Admissão". Preencha o nome, e-mail e cargo previsto do futuro colaborador.',
        route: '/colaboradores?tab=admissao',
      },
      {
        title: '2. Preenchimento pelo Candidato',
        description: 'O candidato recebe um e-mail ou link de WhatsApp com token seguro. Ele faz upload do RG/CNH, comprovante de residência e preenche dependentes pelo celular.',
      },
      {
        title: '3. Homologação e Contratação pelo DP',
        description: 'O DP revisa os documentos na fila de admissões, clica em "Homologar e Criar Contrato" e o colaborador é inserido imediatamente no quadro ativo, disparando o evento S-2200 do eSocial.',
        route: '/colaboradores?tab=admissao',
      },
    ],
  },
  {
    id: 'gestao-ponto',
    title: 'Tratamento de Ponto e Emissão de Espelho (Portaria 671)',
    category: 'Ponto',
    duration: '3 Passos • 8 min',
    summary: 'Fluxo diário de batidas, conciliação de marcações faltantes, banco de horas e aprovação do espelho.',
    steps: [
      {
        title: '1. Auditoria Diária de Marcações (AFD / REP)',
        description: 'Acesse Ponto & Jornadas > Gestão Diária. Verifique batidas ímpares, atrasos e solicitações de esquecimento enviadas pelos colaboradores.',
        route: '/ponto?tab=gestao',
      },
      {
        title: '2. Aprovações da Equipe pelos Gestores',
        description: 'Na aba "Aprovações da Equipe", gestores de departamento validam atestados médicos, abonos de faltas e autorizações de horas extras.',
        route: '/ponto?tab=aprovacoes',
      },
      {
        title: '3. Emissão e Fechamento do Espelho de Ponto',
        description: 'Acesse "Espelho & Fechamento" para gerar o espelho consolidado mensal de cada contrato com assinatura digital do empregado.',
        route: '/ponto?tab=espelho',
      },
    ],
  },
  {
    id: 'programacao-ferias',
    title: 'Programação e Concessão de Férias Individuais e Coletivas',
    category: 'Férias',
    duration: '4 Passos • 12 min',
    summary: 'Fluxo completo do período aquisitivo à concessão de dias, abono pecuniário (venda de 10 dias) e adiantamento de 13º salário.',
    steps: [
      {
        title: '1. Controle do Período Aquisitivo e Concessivo',
        description: 'Acesse Colaboradores > Férias para acompanhar a linha do tempo de aquisição de cada funcionário, evitando a dobra legal prevista no art. 137 da CLT.',
        route: '/ferias',
      },
      {
        title: '2. Agendamento e Fracionamento (Reforma Trabalhista)',
        description: 'Selecione o contrato e clique em "Programar Férias". É permitido o fracionamento em até 3 períodos (sendo um não inferior a 14 dias e nenhum menor que 5 dias).',
        route: '/ferias',
      },
      {
        title: '3. Opção de Abono Pecuniário e 1ª Parcela do 13º',
        description: 'Defina se haverá conversão de 1/3 em abono pecuniário e se o colaborador solicitou adiantamento da 1ª parcela do 13º salário.',
      },
      {
        title: '4. Cálculo do Recibo de Férias e Pagamento Antecipado',
        description: 'O cálculo apura a remuneração integral + 1/3 constitucional, com vencimento legal de pagamento até 2 dias antes do início do gozo (art. 145 CLT).',
        route: '/folha?tab=processamento',
      },
    ],
  },
];

interface GlossaryTerm {
  term: string;
  acronym: string;
  category: 'Trabalhista' | 'Previdenciário' | 'eSocial' | 'Ponto';
  definition: string;
}

const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    acronym: 'CCT',
    term: 'Convenção Coletiva de Trabalho',
    category: 'Trabalhista',
    definition: 'Acordo normativo celebrado entre sindicato dos empregados e sindicato patronal que estipula condições aplicáveis a toda a categoria (pisos, adicionais e benefícios).',
  },
  {
    acronym: 'ACT',
    term: 'Acordo Coletivo de Trabalho',
    category: 'Trabalhista',
    definition: 'Pacto estipulado entre o sindicato profissional e uma empresa específica, com regras válidas exclusivamente no âmbito daquela organização.',
  },
  {
    acronym: 'RAT / FAP',
    term: 'Risco Ambiental do Trabalho e Fator Acidentário',
    category: 'Previdenciário',
    definition: 'Alíquota de 1% a 3% (RAT) multiplicada pelo multiplicador de desempenho da empresa (FAP de 0,5 a 2,0) para cobrir custos de acidentes e aposentadorias especiais.',
  },
  {
    acronym: 'CBO',
    term: 'Classificação Brasileira de Ocupações',
    category: 'Trabalhista',
    definition: 'Código oficial do Ministério do Trabalho que identifica a atividade profissional desempenhada pelo empregado para fins de registro e eSocial.',
  },
  {
    acronym: 'DSR',
    term: 'Descanso Semanal Remunerado',
    category: 'Trabalhista',
    definition: 'Repouso remunerado de 24 horas consecutivas garantido por lei, com reflexos obrigatórios sobre horas extras e adicionais noturnos calculados na folha.',
  },
  {
    acronym: 'S-1200',
    term: 'Remuneração de Trabalhador RGPS',
    category: 'eSocial',
    definition: 'Evento mensal do eSocial que discrimina todas as rubricas de vencimentos e descontos devidas a cada colaborador na competência.',
  },
  {
    acronym: 'S-2200',
    term: 'Cadastramento Inicial e Admissão',
    category: 'eSocial',
    definition: 'Evento enviado antes do início da prestação de serviços com dados cadastrais, cargo, salário, jornada e local de trabalho do admitido.',
  },
  {
    acronym: 'S-2299',
    term: 'Desligamento de Vínculo',
    category: 'eSocial',
    definition: 'Evento rescisório transmitido ao eSocial contendo as verbas rescisórias e as datas de término do contrato de trabalho.',
  },
  {
    acronym: 'AFD / REP-P',
    term: 'Arquivo Fonte de Dados / Registrador Eletrônico',
    category: 'Ponto',
    definition: 'Arquivo padronizado pela Portaria 671 MTE contendo o registro bruto e imutável das marcações de ponto feitas pelos colaboradores.',
  },
];

const FAQS: FaqItem[] = [
  {
    question: 'Por que vejo o aviso "Acesso Pendente" ao entrar no sistema?',
    answer: 'No CoupleRH, a conta do usuário pode existir sem estar obrigatoriamente amarrada a uma única empresa fixa. Se você visualiza a tela de Acesso Pendente, significa que seu usuário foi cadastrado, mas o administrador ainda não associou seu perfil a uma ou mais filiais ativas. Solicite ao Gestor do RH ou Administrador para conceder acesso em Configurações > Usuários & Permissões.',
    tags: ['empresa', 'acesso', 'permissao', 'login'],
  },
  {
    question: 'Como funciona o cálculo das faixas progressivas do INSS e dedução do IRRF?',
    answer: 'O motor de folha segue estritamente a Emenda Constitucional 103/2019. O INSS é apurado fatiando o salário pelas faixas progressivas (7,5%, 9%, 12% e 14%) até o teto oficial. Para o IRRF, o sistema compara automaticamente o desconto simplificado (25% do teto) com as deduções legais (INSS + R$ 189,59 por dependente + pensão) e aplica a opção mais vantajosa para o colaborador.',
    tags: ['inss', 'irrf', 'tributos', 'calculo', 'motor'],
  },
  {
    question: 'O que fazer quando uma batida de ponto for esquecida pelo funcionário?',
    answer: 'O funcionário pode registrar uma solicitação de inclusão de batida direto pelo Portal do Colaborador (web ou app PWA). Essa solicitação entra na aba "Aprovações da Equipe" do gestor de DP. Uma vez aprovada, a marcação é inserida com status justificado e registrada na auditoria conforme a Portaria 671 MTE.',
    tags: ['ponto', 'batida', 'esquecimento', 'portaria 671'],
  },
  {
    question: 'Como cadastrar novas Convenções Coletivas e Pisos Salariais por Sindicato?',
    answer: 'Acesse Estrutura Organizacional > aba "Sindicatos & CCT". Localize o sindicato da categoria e clique em "Adicionar Convenção (CCT)". Você poderá cadastrar vigência, piso salarial normativo, percentuais de horas extras diferenciadas (ex: 60% e 100%) e regras de adicionais de tempo de serviço (anuênio, triênio, quinquênio).',
    tags: ['sindicato', 'cct', 'piso', 'adicional', 'convencao'],
  },
  {
    question: 'Como instalar o aplicativo no celular para o Portal do Colaborador (PWA)?',
    answer: 'Ao abrir o link do portal (/portal/login ou /portal/dashboard) no navegador do celular (Chrome no Android ou Safari no iPhone), o sistema exibe automaticamente um convite para instalar. No Android, basta clicar em "Instalar Agora". No iPhone, toque em Compartilhar > "Adicionar à Tela de Início". O app passa a funcionar direto na tela inicial sem precisar de App Store.',
    tags: ['pwa', 'mobile', 'celular', 'portal', 'app'],
  },
];

export default function Help() {
  const [activeTab, setActiveTab] = useState<'modulos' | 'playbooks' | 'glossario' | 'faq' | 'suporte'>('modulos');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>('fechamento-folha');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const selectedPlaybook = useMemo(() => {
    return PLAYBOOKS.find(p => p.id === selectedPlaybookId) || PLAYBOOKS[0];
  }, [selectedPlaybookId]);

  // Filtro de FAQ
  const filteredFaqs = useMemo(() => {
    if (!searchTerm.trim()) return FAQS;
    const term = searchTerm.toLowerCase();
    return FAQS.filter(f => 
      f.question.toLowerCase().includes(term) || 
      f.answer.toLowerCase().includes(term) ||
      f.tags.some(t => t.includes(term))
    );
  }, [searchTerm]);

  // Filtro do Glossário
  const filteredGlossary = useMemo(() => {
    if (!searchTerm.trim()) return GLOSSARY_TERMS;
    const term = searchTerm.toLowerCase();
    return GLOSSARY_TERMS.filter(g => 
      g.acronym.toLowerCase().includes(term) || 
      g.term.toLowerCase().includes(term) ||
      g.definition.toLowerCase().includes(term) ||
      g.category.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  return (
    <div className="max-w-[1400px] mx-auto space-y-6">
      
      {/* Banner Principal com Busca */}
      <div className="bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 rounded-3xl p-6 sm:p-10 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-primary-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="max-w-2xl space-y-3 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-500/20 text-primary-300 text-xs font-semibold border border-primary-500/30">
            <Sparkles size={14} /> Base de Conhecimento coupleRH v2.0
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-display">
            Como podemos ajudar você hoje?
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Guias completos de processos, roteiros passo a passo de folha e respostas imediatas para o seu Departamento Pessoal.
          </p>

          {/* Campo de Pesquisa */}
          <div className="pt-2 relative">
            <Search className="absolute left-4 top-5 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Pesquise por rotinas: folha, admissão, ponto, sindicatos, eSocial, PWA..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 bg-white/10 hover:bg-white/15 focus:bg-white text-white focus:text-slate-900 placeholder:text-slate-400 rounded-2xl text-sm border border-white/20 focus:outline-none focus:ring-4 focus:ring-primary-500/30 transition-all shadow-inner"
            />
          </div>
        </div>
      </div>

      {/* Navegação entre Abas de Ajuda */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-3 overflow-x-auto pb-px">
          {[
            { id: 'modulos', label: '7 Módulos do Sistema', icon: BookOpen },
            { id: 'playbooks', label: 'Playbooks Passo a Passo', icon: PlayCircle },
            { id: 'glossario', label: `Glossário Trabalhista (${filteredGlossary.length})`, icon: BookMarked },
            { id: 'faq', label: `Perguntas Frequentes (${filteredFaqs.length})`, icon: HelpCircle },
            { id: 'suporte', label: 'Canais de Suporte & Links Legais', icon: LifeBuoy },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 py-3 px-4 border-b-2 font-semibold text-sm whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'border-primary-600 text-primary-600 bg-primary-50/50 rounded-t-xl'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                }`}
              >
                <Icon size={17} className={isActive ? 'text-primary-600' : 'text-slate-400'} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Conteúdo das Abas */}
      <div className="pt-2">
        {/* ABA 1: Módulos do Sistema */}
        {activeTab === 'modulos' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: Users,
                title: '1. Colaboradores & Admissão',
                desc: 'Quadro de contratos ativos, admissão digital self-service via link, movimentações contratuais e desligamentos.',
                route: '/colaboradores',
                color: 'text-blue-600 bg-blue-50 border-blue-200',
              },
              {
                icon: Building2,
                title: '2. Estrutura Organizacional',
                desc: 'Empresas, filiais, departamentos, setores, centros de custo, cargos com CBO, lotações e convenções sindicais (CCT).',
                route: '/organizacao',
                color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
              },
              {
                icon: Watch,
                title: '3. Ponto & Jornadas',
                desc: 'Auditoria de arquivos AFD/REP, espelho mensal, conciliação de tolerâncias, banco de horas, escalas e feriados.',
                route: '/ponto',
                color: 'text-amber-600 bg-amber-50 border-amber-200',
              },
              {
                icon: Calculator,
                title: '4. Folha de Pagamento',
                desc: 'Motor de cálculo com apuração progressiva de INSS, IRRF, FGTS, férias individuais/coletivas, afastamentos e holerites.',
                route: '/folha',
                color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
              },
              {
                icon: FolderLock,
                title: '5. Central de Documentos',
                desc: 'Cofre digital com verificação criptográfica por SHA-256, recepção de comprovantes de admissão e modelos contratuais.',
                route: '/documentos',
                color: 'text-purple-600 bg-purple-50 border-purple-200',
              },
              {
                icon: Network,
                title: '6. Exportações & Integrações',
                desc: 'Monitor de mensageria do eSocial governamental, eventos de SST (S-2210, S-2220, S-2240) e integração contábil com ERP.',
                route: '/integracoes',
                color: 'text-rose-600 bg-rose-50 border-rose-200',
              },
            ].map((module, idx) => {
              const Icon = module.icon;
              return (
                <div 
                  key={idx}
                  className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${module.color}`}>
                      <Icon size={24} />
                    </div>
                    <h3 className="font-extrabold text-slate-900 text-base font-display">
                      {module.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {module.desc}
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-100">
                    <a
                      href={module.route}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-800 transition-colors"
                    >
                      Acessar módulo <ArrowRight size={14} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ABA 2: Playbooks Passo a Passo */}
        {activeTab === 'playbooks' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Lista Lateral de Playbooks */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
                Roteiros Práticos
              </h3>
              {PLAYBOOKS.map((p) => {
                const isSelected = selectedPlaybook.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPlaybookId(p.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white border-primary-500 shadow-md ring-1 ring-primary-500/20'
                        : 'bg-white/60 border-slate-200 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-primary-600 mb-1">
                      <span>{p.category}</span>
                      <span className="text-slate-400 font-normal">{p.duration}</span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      {p.title}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {p.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Visualizador do Roteiro Selecionado */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <span className="text-xs font-bold text-primary-600 bg-primary-50 px-2.5 py-1 rounded-md">
                  {selectedPlaybook.category}
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 font-display mt-2">
                  {selectedPlaybook.title}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {selectedPlaybook.summary}
                </p>
              </div>

              {/* Steps */}
              <div className="space-y-6 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-slate-200">
                {selectedPlaybook.steps.map((step, idx) => (
                  <div key={idx} className="relative flex items-start gap-4 pl-1">
                    <div className="w-6 h-6 rounded-full bg-primary-600 text-white font-bold text-xs flex items-center justify-center shrink-0 z-10 ring-4 ring-white">
                      {idx + 1}
                    </div>
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex-1 space-y-2">
                      <h4 className="font-bold text-slate-900 text-sm">
                        {step.title}
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {step.description}
                      </p>
                      {step.route && (
                        <a
                          href={step.route}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-800 mt-1"
                        >
                          Ir para esta tela <ChevronRight size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ABA GLOSSÁRIO: Dicionário Trabalhista & eSocial */}
        {activeTab === 'glossario' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Glossário Trabalhista, Previdenciário & eSocial
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mini dicionário com os termos técnicos, siglas de eventos e normas mais recorrentes do Departamento Pessoal.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
              {filteredGlossary.map((g, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-sm text-primary-700 bg-primary-100/70 px-2 py-0.5 rounded">
                        {g.acronym}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-white border border-slate-200 px-2 py-0.5 rounded">
                        {g.category}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      {g.term}
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {g.definition}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {filteredGlossary.length === 0 && (
              <div className="text-center py-8 text-slate-500 text-sm">
                Nenhum termo do glossário encontrado para "{searchTerm}".
              </div>
            )}
          </div>
        )}

        {/* ABA 3: FAQ */}
        {activeTab === 'faq' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Perguntas e Respostas Frequentes
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tire dúvidas imediatas sobre o funcionamento do sistema e regras de negócio.
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {filteredFaqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl overflow-hidden transition-all"
                  >
                    <button
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between p-4 text-left font-bold text-sm text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Lightbulb size={16} className={isOpen ? 'text-primary-600' : 'text-slate-400'} />
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={16}
                        className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="p-4 pt-1 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600 leading-relaxed animate-fade-in">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredFaqs.length === 0 && (
                <div className="text-center py-8 text-slate-500 text-sm">
                  Nenhuma pergunta encontrada para o termo "{searchTerm}".
                </div>
              )}
            </div>
          </div>
        )}

        {/* ABA 4: Suporte & Links Legais */}
        {activeTab === 'suporte' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center">
                <LifeBuoy size={24} />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Canais Oficiais de Suporte
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Atendimento especializado para configurações avançadas, migração de dados e homologação da VPS.
                </p>
              </div>
              <div className="space-y-2 pt-2 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Equipe Técnica DP:</span>
                  <span className="font-bold text-slate-800">suporte@couplerh.com.br</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Horário de Atendimento:</span>
                  <span className="font-bold text-slate-800">Segunda a Sexta, 08h às 18h</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Parâmetros e Legislação Vigente
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Atalhos diretos para as tabelas oficiais e manuais de orientação governamentais.
                </p>
              </div>
              <div className="space-y-2 pt-2">
                <a
                  href="/configuracoes/tabelas-legais"
                  className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition-colors"
                >
                  <span>Tabelas de INSS, IRRF e Salário Mínimo</span>
                  <ChevronRight size={14} className="text-slate-400" />
                </a>
                <a
                  href="https://www.gov.br/esocial/pt-br/documentacao-tecnica"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition-colors"
                >
                  <span>Manual de Orientação do eSocial (MOS)</span>
                  <ExternalLink size={14} className="text-slate-400" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
