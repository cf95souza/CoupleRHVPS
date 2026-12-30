import crypto from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../auth/authMiddleware.js';

// Mapeamento de nomes de tabelas legadas/aliases para os nomes reais no PostgreSQL 17
const TABLE_ALIASES: Record<string, string> = {
  people: 'workers',
  employment_contracts: 'contracts',
  employee_scales: 'contract_work_shifts',
  salary_adjustments: 'contract_salaries',
  employee_loans: 'payroll_loans',
  employee_fixed_events: 'payroll_fixed_events',
  time_daily_summary: 'time_punch_daily_summaries',
  payroll_rubrics: 'rubrics',
  work_schedules: 'work_shifts',
  vacation_vesting_periods: 'vacation_periods',
  vacation_requests: 'vacation_schedules',
  audit_logs_view: 'audit_logs',
  timesheets: 'timesheet_closures',
};

// Tabelas autorizadas com RLS nativo ativo
const ALLOWED_TABLES = new Set([
  'companies',
  'establishments',
  'departments',
  'sectors',
  'positions',
  'cost_centers',
  'workplaces',
  'contract_types',
  'holidays',
  'workers',
  'contracts',
  'contract_work_shifts',
  'contract_salaries',
  'employment_contract_history',
  'dependents',
  'leaves',
  'vacation_periods',
  'vacation_schedules',
  'vacation_requests',
  'terminations',
  'work_shifts',
  'time_devices',
  'time_punch_records',
  'time_punch_daily_summaries',
  'time_entry_adjustments',
  'time_punch_adjustments',
  'time_bank_accounts',
  'time_bank_transactions',
  'time_period_closures',
  'timesheet_closures',
  'timesheet_contests',
  'afd_files',
  'inss_parameters',
  'irrf_parameters',
  'general_legal_parameters',
  'legal_versions',
  'benefit_catalogs',
  'employee_benefits',
  'employee_benefit_dependents',
  'benefit_copayments',
  'benefit_import_batches',
  'unions',
  'collective_agreements',
  'payroll_loans',
  'employee_balance_debts',
  'rubrics',
  'payroll_periods',
  'payroll_variable_events',
  'payroll_fixed_events',
  'payslips',
  'payslip_items',
  'payroll_memory_calc',
  'employee_deductions',
  'employee_documents',
  'document_templates',
  'worker_personal_documents',
  'sst_health_exams',
  'stored_files',
  'tenants',
  'tenant_users',
  'tenant_user_scopes',
  'tenant_settings',
  'user_profiles',
  'roles',
  'permissions',
  'role_permissions',
  'audit_logs',
  'audit_logs_view',
  'system_operational_alerts',
]);

const GLOBAL_TABLES_WITHOUT_TENANT = new Set([
  'legal_versions',
  'general_legal_parameters',
  'inss_parameters',
  'irrf_parameters',
  'permissions',
  'role_permissions',
]);

const LEGAL_PARAM_TABLES = new Set([
  'legal_versions',
  'general_legal_parameters',
  'inss_parameters',
  'irrf_parameters',
]);

const ALLOWED_RPC = new Set([
  'calculate_payroll_period',
  'close_payroll_period',
  'reopen_payroll_period',
  'register_time_punch',
  'import_afd_punch_records',
  'generate_vacation_periods',
  'update_tenant_user_access',
  'list_tenant_users_with_profiles',
  'can_access_contract',
  'has_permission',
  'update_worker_document_status',
  'get_worker_personal_documents',
]);

/**
 * Serializa campos JSONB de work_shifts (shifts / schedule_data) para evitar
 * que o driver pg converta arrays JS em arrays PostgreSQL ("{...}") em vez de JSON.
 */
function normalizeWorkShiftFields(record: Record<string, any>): void {
  if (record.shifts !== undefined && record.shifts !== null && typeof record.shifts === 'object') {
    record.shifts = JSON.stringify(record.shifts);
  }
  if (record.schedule_data !== undefined && record.schedule_data !== null && typeof record.schedule_data === 'object') {
    record.schedule_data = JSON.stringify(record.schedule_data);
  }
  if (record.shifts !== undefined && record.schedule_data === undefined) {
    record.schedule_data = record.shifts;
  } else if (record.schedule_data !== undefined && record.shifts === undefined) {
    record.shifts = record.schedule_data;
  }
}

/**
 * Normaliza campos de employee_deductions entre o formato do frontend (amount_type/value)
 * e o formato legado do motor (percentage/fixed_amount).
 */
function normalizeEmployeeDeductionFields(record: Record<string, any>): void {
  if (record.amount_type !== undefined && record.value !== undefined && record.value !== null) {
    const numVal = Number(record.value);
    if (String(record.amount_type).toUpperCase() === 'PERCENTAGE') {
      record.amount_type = 'PERCENTAGE';
      record.percentage = numVal;
      record.fixed_amount = null;
    } else {
      record.amount_type = 'FIXED';
      record.fixed_amount = numVal;
      record.percentage = null;
    }
  }
}

/**
 * Normaliza um registro antes de INSERT/UPSERT no PostgreSQL 17,
 * preservando compatibilidade com colunas legadas e garantindo isolamento por tenant.
 */
function normalizeWorkerFields(record: Record<string, any>) {
  const workerColMap: Record<string, string> = {
    zip_code: 'address_zip',
    street: 'address_street',
    number: 'address_number',
    complement: 'address_complement',
    neighborhood: 'address_district',
    city: 'address_city',
    state: 'address_state',
    account_type: 'bank_account_type',
    pix_type: 'pix_key_type',
  };
  for (const [legacyKey, targetKey] of Object.entries(workerColMap)) {
    if (record[legacyKey] !== undefined) {
      if (record[targetKey] === undefined) record[targetKey] = record[legacyKey];
      delete record[legacyKey];
    }
  }
  if (record.person_id !== undefined) {
    delete record.person_id;
  }
  if (record.agency !== undefined) {
    record.bank_agency = record.agency_digit
      ? `${record.agency}-${record.agency_digit}`
      : record.agency || null;
    delete record.agency;
    delete record.agency_digit;
  }
  if (record.account_number !== undefined) {
    record.bank_account = record.account_digit
      ? `${record.account_number}-${record.account_digit}`
      : record.account_number || null;
    delete record.account_number;
    delete record.account_digit;
  }
  // Remove máscara e limita campos varchar para evitar erro 22001 (value too long)
  if (typeof record.cpf === 'string') {
    record.cpf = record.cpf.replace(/\D/g, '').slice(0, 11);
  }
  if (typeof record.pis === 'string') {
    const cleaned = record.pis.replace(/\D/g, '').slice(0, 11);
    record.pis = cleaned || null;
  }
  if (typeof record.pis_pasep === 'string') {
    const cleaned = record.pis_pasep.replace(/\D/g, '').slice(0, 20);
    record.pis_pasep = cleaned || null;
  }
  if (typeof record.address_zip === 'string') {
    const cleaned = record.address_zip.replace(/\D/g, '').slice(0, 10);
    record.address_zip = cleaned || null;
  }
  for (const stateField of ['address_state', 'rg_state', 'ctps_state'] as const) {
    if (typeof record[stateField] === 'string') {
      const cleaned = record[stateField].trim().toUpperCase().slice(0, 2);
      record[stateField] = cleaned || null;
    }
  }
}

function normalizeWriteRecord(
  resolvedTable: string,
  rawRecord: Record<string, any>,
  tenantId: string | null | undefined,
  forceTenant: boolean
): Record<string, any> {
  const dataToInsert: Record<string, any> = { ...rawRecord };

  if (!GLOBAL_TABLES_WITHOUT_TENANT.has(resolvedTable) && tenantId) {
    if (forceTenant || dataToInsert.tenant_id === undefined) {
      dataToInsert.tenant_id = tenantId;
    }
  }

  if ((resolvedTable === 'payslips' || resolvedTable === 'payroll_variable_events') && dataToInsert.period_id !== undefined) {
    if (!dataToInsert.payroll_period_id) dataToInsert.payroll_period_id = dataToInsert.period_id;
    delete dataToInsert.period_id;
  }
  if (resolvedTable === 'payroll_variable_events' && dataToInsert.amount !== undefined) {
    if (dataToInsert.manual_value === undefined) dataToInsert.manual_value = dataToInsert.amount;
    delete dataToInsert.amount;
  }
  if (resolvedTable === 'payroll_variable_events' && dataToInsert.company_id !== undefined) {
    delete dataToInsert.company_id;
  }
  if (resolvedTable === 'payroll_periods') {
    const y = Number(dataToInsert.year);
    const m = Number(dataToInsert.month);
    if (!dataToInsert.competence_date && y && m) {
      dataToInsert.competence_date = `${y}-${String(m).padStart(2, '0')}-01`;
    }
    if (!dataToInsert.payment_date && y && m) {
      const nextMonth = m === 12 ? 1 : m + 1;
      const nextYear = m === 12 ? y + 1 : y;
      dataToInsert.payment_date = `${nextYear}-${String(nextMonth).padStart(2, '0')}-05`;
    }
  }
  if (resolvedTable === 'rubrics' && dataToInsert.is_active !== undefined) {
    if (!dataToInsert.status) dataToInsert.status = dataToInsert.is_active ? 'ACTIVE' : 'RETIRED';
    delete dataToInsert.is_active;
  }
  if (resolvedTable === 'vacation_schedules') {
    if (dataToInsert.vesting_period_id && !dataToInsert.vacation_period_id) {
      dataToInsert.vacation_period_id = dataToInsert.vesting_period_id;
    }
    if (dataToInsert.days_taken !== undefined && dataToInsert.days_count === undefined) {
      dataToInsert.days_count = dataToInsert.days_taken;
    }
    if (dataToInsert.cash_allowance_days !== undefined && dataToInsert.sell_days_count === undefined) {
      dataToInsert.sell_days_count = dataToInsert.cash_allowance_days;
    }
  }
  if (resolvedTable === 'vacation_periods') {
    if (dataToInsert.start_date && !dataToInsert.acquisition_start) {
      dataToInsert.acquisition_start = dataToInsert.start_date;
    }
    if (dataToInsert.end_date && !dataToInsert.acquisition_end) {
      dataToInsert.acquisition_end = dataToInsert.end_date;
    }
    if (dataToInsert.concessive_end_date && !dataToInsert.concessive_end) {
      dataToInsert.concessive_end = dataToInsert.concessive_end_date;
    }
    if (dataToInsert.earned_days !== undefined && dataToInsert.days_accrued === undefined) {
      dataToInsert.days_accrued = dataToInsert.earned_days;
    }
    if (dataToInsert.taken_days !== undefined && dataToInsert.days_taken === undefined) {
      dataToInsert.days_taken = dataToInsert.taken_days;
    }
    if (dataToInsert.remaining_days !== undefined && dataToInsert.days_remaining === undefined) {
      dataToInsert.days_remaining = dataToInsert.remaining_days;
    }
  }
  if (resolvedTable === 'employee_documents') {
    if (dataToInsert.document_type && !dataToInsert.category) {
      dataToInsert.category = dataToInsert.document_type;
    }
    if (dataToInsert.requires_employee_signature !== undefined && dataToInsert.requires_signature === undefined) {
      dataToInsert.requires_signature = dataToInsert.requires_employee_signature;
    }
  }
  if (resolvedTable === 'document_templates' && Array.isArray(dataToInsert.variables)) {
    dataToInsert.variables = JSON.stringify(dataToInsert.variables);
  }
  if (resolvedTable === 'time_period_closures' && dataToInsert.summary && typeof dataToInsert.summary === 'object') {
    dataToInsert.summary = JSON.stringify(dataToInsert.summary);
  }
  if (resolvedTable === 'work_shifts') {
    normalizeWorkShiftFields(dataToInsert);
  }
  if (resolvedTable === 'employee_deductions') {
    normalizeEmployeeDeductionFields(dataToInsert);
  }
  if (resolvedTable === 'workers') {
    normalizeWorkerFields(dataToInsert);
  }
  if (resolvedTable === 'contract_work_shifts') {
    if (dataToInsert.work_schedule_id !== undefined) {
      if (!dataToInsert.work_shift_id) dataToInsert.work_shift_id = dataToInsert.work_schedule_id;
      delete dataToInsert.work_schedule_id;
    }
    if (dataToInsert.start_date !== undefined) {
      if (!dataToInsert.valid_from) dataToInsert.valid_from = dataToInsert.start_date;
      delete dataToInsert.start_date;
    }
    if (dataToInsert.end_date !== undefined) {
      if (dataToInsert.valid_to === undefined) dataToInsert.valid_to = dataToInsert.end_date;
      delete dataToInsert.end_date;
    }
    if (Array.isArray(dataToInsert.weekly_schedule)) {
      dataToInsert.weekly_schedule = JSON.stringify(dataToInsert.weekly_schedule);
    }
  }
  if (resolvedTable === 'contracts') {
    if (dataToInsert.status === 'INACTIVE') {
      dataToInsert.status = 'TERMINATED';
    }
    if (dataToInsert.esocial_matricula !== undefined) {
      if (!dataToInsert.registration_number && String(dataToInsert.esocial_matricula || '').trim() !== '') {
        dataToInsert.registration_number = String(dataToInsert.esocial_matricula).trim();
      }
      delete dataToInsert.esocial_matricula;
    }
    if (
      dataToInsert.registration_number === null ||
      (typeof dataToInsert.registration_number === 'string' && dataToInsert.registration_number.trim() === '')
    ) {
      delete dataToInsert.registration_number;
    }
    if (dataToInsert.work_schedule_id !== undefined) {
      delete dataToInsert.work_schedule_id;
    }
    if (dataToInsert.allow_cumulative_hazard_allowances !== undefined) {
      delete dataToInsert.allow_cumulative_hazard_allowances;
    }
    if (!dataToInsert.establishment_id && dataToInsert.company_id) {
      dataToInsert.establishment_id = dataToInsert.company_id;
    }
  }
  if (resolvedTable === 'time_punch_records') {
    if (!dataToInsert.sync_origin && dataToInsert.source === 'IMPORT') {
      dataToInsert.sync_origin = 'REP_AFD';
    }
    if (!dataToInsert.sha256_hash) {
      const seed = `${dataToInsert.tenant_id || ''}|${dataToInsert.device_id || ''}|${dataToInsert.nsr ?? ''}|${dataToInsert.punched_at || ''}`;
      dataToInsert.sha256_hash = crypto.createHash('sha256').update(seed).digest('hex');
    }
  }

  return dataToInsert;
}

/**
 * Remove blocos de relação embutida como "companies (...)" da string de seleção de colunas físicas
 */
function stripNestedRelations(rawSelect: string): string {
  let result = '';
  let parenDepth = 0;
  let wordBuffer = '';

  for (let i = 0; i < rawSelect.length; i++) {
    const char = rawSelect[i];

    if (char === '(') {
      parenDepth++;
      wordBuffer = ''; // Descarta o nome da relação que antecedia o '('
    } else if (char === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if (parenDepth === 0) {
      if (char === ',' || char === '\n' || char === '\r') {
        result += wordBuffer + char;
        wordBuffer = '';
      } else {
        wordBuffer += char;
      }
    }
  }
  result += wordBuffer;
  return result;
}

export const dataBridgeRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', authenticate);

  // Bloqueio absoluto de escrita para perfil Portal do Dono (exclusivamente leitura/visualização/download)
  app.addHook('preHandler', async (request, reply) => {
    if (request.method !== 'GET' && request.user?.role === 'company_owner') {
      return reply.status(403).send({
        success: false,
        code: 'FORBIDDEN_READ_ONLY_OWNER',
        error: 'Acesso negado: o Portal do Dono permite apenas leitura, visualização e download.',
      });
    }
  });

  // 1. Consulta Tipada a Tabelas do Banco de Dados com RLS Ativo
  app.get('/data/:table', async (request, reply) => {
    const { table } = request.params as { table: string };
    const resolvedTable = TABLE_ALIASES[table] || table;

    if (!ALLOWED_TABLES.has(resolvedTable)) {
      return reply.status(403).send({
        success: false,
        code: 'TABLE_ACCESS_DENIED',
        error: `Acesso à tabela '${table}' (${resolvedTable}) não permitido pela política de segurança.`,
      });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    const query = request.query as Record<string, any>;
    const selectParam = typeof query.select === 'string' && query.select.length > 0 ? query.select : '*';
    const limitParam = Math.min(1000, Math.max(1, parseInt(query.limit || '100', 10)));

    // Extrai colunas diretas removendo relações embutidas
    const directSelectPart = stripNestedRelations(selectParam);
    const rawTokens = directSelectPart.split(',').map((t) => t.trim()).filter(Boolean);

    const selectColumns: string[] = [];
    let hasWildcard = false;

    for (const token of rawTokens) {
      if (token === '*') {
        hasWildcard = true;
        break;
      }
      const cleanCol = token.replace(/[^a-zA-Z0-9_]/g, '');
      if (cleanCol) {
        if ((resolvedTable === 'payslips' || resolvedTable === 'payroll_variable_events') && cleanCol === 'period_id') {
          selectColumns.push(`"root"."payroll_period_id" AS period_id`);
        } else if (resolvedTable === 'payroll_variable_events' && cleanCol === 'amount') {
          selectColumns.push(`"root"."manual_value" AS amount`);
        } else if (resolvedTable === 'companies' && cleanCol === 'is_active') {
          selectColumns.push(`("root"."status" = 'ACTIVE') AS is_active`);
        } else if (resolvedTable === 'workers' && cleanCol === 'esocial_matricula') {
          selectColumns.push(`(SELECT ct.registration_number FROM public.contracts ct WHERE ct.worker_id = "root".id ORDER BY ct.admission_date DESC LIMIT 1) AS esocial_matricula`);
        } else if (resolvedTable === 'workers' && cleanCol === 'person_id') {
          selectColumns.push(`"root"."id" AS person_id`);
        } else if (resolvedTable === 'workers' && cleanCol === 'company_id') {
          selectColumns.push(`COALESCE("root"."company_id", (SELECT ct.company_id FROM public.contracts ct WHERE ct.worker_id = "root".id ORDER BY ct.admission_date DESC LIMIT 1)) AS company_id`);
        } else if (resolvedTable === 'workers' && cleanCol === 'contract_id') {
          selectColumns.push(`COALESCE("root"."contract_id", (SELECT ct.id FROM public.contracts ct WHERE ct.worker_id = "root".id ORDER BY ct.admission_date DESC LIMIT 1)) AS contract_id`);
        } else if (resolvedTable === 'time_punch_daily_summaries' && cleanCol === 'date') {
          selectColumns.push(`COALESCE("root"."date", "root"."work_date") AS date`);
        } else if (resolvedTable === 'time_punch_daily_summaries' && cleanCol === 'worker_id') {
          selectColumns.push(`COALESCE("root"."worker_id", (SELECT ct.worker_id FROM public.contracts ct WHERE ct.id = "root".contract_id)) AS worker_id`);
        } else if (resolvedTable === 'time_punch_daily_summaries' && cleanCol === 'company_id') {
          selectColumns.push(`COALESCE("root"."company_id", (SELECT ct.company_id FROM public.contracts ct WHERE ct.id = "root".contract_id)) AS company_id`);
        } else if (resolvedTable === 'time_bank_accounts' && cleanCol === 'worker_id') {
          selectColumns.push(`COALESCE("root"."worker_id", (SELECT ct.worker_id FROM public.contracts ct WHERE ct.id = "root".contract_id)) AS worker_id`);
        } else if (resolvedTable === 'time_entry_adjustments' && cleanCol === 'worker_id') {
          selectColumns.push(`COALESCE("root"."worker_id", (SELECT ct.worker_id FROM public.contracts ct WHERE ct.id = "root".contract_id)) AS worker_id`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'start_date') {
          selectColumns.push(`COALESCE("root"."start_date", "root"."acquisition_start") AS start_date`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'end_date') {
          selectColumns.push(`COALESCE("root"."end_date", "root"."acquisition_end") AS end_date`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'concessive_start_date') {
          selectColumns.push(`COALESCE("root"."concessive_start_date", "root"."acquisition_end") AS concessive_start_date`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'concessive_end_date') {
          selectColumns.push(`COALESCE("root"."concessive_end_date", "root"."concessive_end") AS concessive_end_date`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'earned_days') {
          selectColumns.push(`COALESCE("root"."earned_days", "root"."days_accrued") AS earned_days`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'taken_days') {
          selectColumns.push(`COALESCE("root"."taken_days", "root"."days_taken") AS taken_days`);
        } else if (resolvedTable === 'vacation_periods' && cleanCol === 'remaining_days') {
          selectColumns.push(`COALESCE("root"."remaining_days", "root"."days_remaining") AS remaining_days`);
        } else if (resolvedTable === 'vacation_schedules' && cleanCol === 'vesting_period_id') {
          selectColumns.push(`COALESCE("root"."vesting_period_id", "root"."vacation_period_id") AS vesting_period_id`);
        } else if (resolvedTable === 'vacation_schedules' && cleanCol === 'days_taken') {
          selectColumns.push(`COALESCE("root"."days_taken", "root"."days_count") AS days_taken`);
        } else if (resolvedTable === 'vacation_schedules' && cleanCol === 'cash_allowance_days') {
          selectColumns.push(`COALESCE("root"."cash_allowance_days", "root"."sell_days_count") AS cash_allowance_days`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'document_type') {
          selectColumns.push(`COALESCE("root"."document_type", "root"."doc_type", "root"."category") AS document_type`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'doc_type') {
          selectColumns.push(`COALESCE("root"."doc_type", "root"."document_type", "root"."category") AS doc_type`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'requires_employee_signature') {
          selectColumns.push(`COALESCE("root"."requires_employee_signature", "root"."requires_signature", true) AS requires_employee_signature`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'document_hash') {
          selectColumns.push(`COALESCE("root"."document_hash", "root"."hash_original") AS document_hash`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'file_url') {
          selectColumns.push(`COALESCE("root"."file_url", "root"."signed_file_url") AS file_url`);
        } else if (resolvedTable === 'employee_documents' && cleanCol === 'metadata') {
          selectColumns.push(`COALESCE("root"."metadata", '{}'::jsonb) AS metadata`);
        } else {
          selectColumns.push(`"root"."${cleanCol}"`);
        }
      }
    }

    if (hasWildcard || selectColumns.length === 0) {
      selectColumns.unshift('"root".*');
      if (resolvedTable === 'workers') {
        selectColumns.push(
          `(SELECT ct.registration_number FROM public.contracts ct WHERE ct.worker_id = "root".id ORDER BY ct.admission_date DESC LIMIT 1) AS esocial_matricula`,
          `"root".id AS person_id`,
          `NULLIF(SPLIT_PART(COALESCE("root".bank_agency, ''), '-', 1), '') AS agency`,
          `NULLIF(SPLIT_PART(COALESCE("root".bank_agency, ''), '-', 2), '') AS agency_digit`,
          `NULLIF(SPLIT_PART(COALESCE("root".bank_account, ''), '-', 1), '') AS account_number`,
          `NULLIF(SPLIT_PART(COALESCE("root".bank_account, ''), '-', 2), '') AS account_digit`,
          `COALESCE("root".bank_account_type, 'CORRENTE') AS account_type`,
          `"root".pix_key_type AS pix_type`
        );
      }
    }

    // Identifica e constrói subqueries JSON para relações embutidas conhecidas solicitadas no select
    const lowerSelect = selectParam.toLowerCase();

    // 1. Relação com companies
    if (lowerSelect.includes('companies')) {
      selectColumns.push(
        `(SELECT json_build_object('id', c.id, 'corporate_name', c.corporate_name, 'trade_name', c.trade_name, 'cnpj', c.cnpj)
          FROM public.companies c
          WHERE c.id = COALESCE(
            (to_jsonb("root".*) ->> 'company_id')::uuid,
            (SELECT ct.company_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
          )) AS companies`
      );
    }

    // 2. Relação com people
    if (lowerSelect.includes('people') && !lowerSelect.includes('workers(')) {
      if (resolvedTable === 'workers') {
        selectColumns.push(
          `json_build_object(
            'id', "root".id,
            'full_name', "root".full_name,
            'social_name', "root".social_name,
            'cpf', "root".cpf,
            'rg', "root".rg,
            'birth_date', to_char("root".birth_date, 'YYYY-MM-DD'),
            'gender', "root".gender,
            'zip_code', "root".address_zip,
            'street', "root".address_street,
            'number', "root".address_number,
            'complement', "root".address_complement,
            'neighborhood', "root".address_district,
            'city', "root".address_city,
            'state', "root".address_state,
            'country', COALESCE("root".country, 'Brasil'),
            'reference_point', "root".reference_point,
            'residence_type', "root".residence_type,
            'email', "root".email,
            'corporate_email', "root".corporate_email,
            'phone', "root".phone,
            'mobile', COALESCE("root".mobile, "root".phone),
            'emergency_contact_name', "root".emergency_contact_name,
            'emergency_contact_phone', "root".emergency_contact_phone,
            'emergency_contact_relation', "root".emergency_contact_relation,
            'requires_time_punch', COALESCE("root".requires_time_punch, TRUE)
          ) AS people`
        );
      } else {
        selectColumns.push(
          `(SELECT json_build_object(
              'id', w.id,
              'full_name', w.full_name,
              'social_name', w.social_name,
              'cpf', w.cpf,
              'rg', w.rg,
              'birth_date', to_char(w.birth_date, 'YYYY-MM-DD'),
              'gender', w.gender,
              'email', w.email,
              'phone', w.phone,
              'mobile', COALESCE(w.mobile, w.phone),
              'requires_time_punch', COALESCE(w.requires_time_punch, TRUE)
            )
            FROM public.workers w
            WHERE w.id = COALESCE(
              (to_jsonb("root".*) ->> 'worker_id')::uuid,
              (SELECT ct.worker_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
            )) AS people`
        );
      }
    }

    // 3. Relação com workers
    if (lowerSelect.includes('workers') && resolvedTable !== 'workers') {
      selectColumns.push(
        `(SELECT json_build_object(
            'id', w.id,
            'full_name', w.full_name,
            'cpf', w.cpf,
            'requires_time_punch', COALESCE(w.requires_time_punch, TRUE),
            'person_id', w.id,
            'esocial_matricula', (SELECT ct.registration_number FROM public.contracts ct WHERE ct.worker_id = w.id ORDER BY ct.admission_date DESC LIMIT 1),
            'people', json_build_object('id', w.id, 'full_name', w.full_name, 'cpf', w.cpf, 'email', w.email, 'phone', w.phone, 'mobile', COALESCE(w.mobile, w.phone), 'requires_time_punch', COALESCE(w.requires_time_punch, TRUE))
          )
          FROM public.workers w
          WHERE w.id = COALESCE(
            (to_jsonb("root".*) ->> 'worker_id')::uuid,
            (SELECT ct.worker_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
          )) AS workers`
      );
    }

    // 4. Relação com employment_contracts / contracts
    if (lowerSelect.includes('employment_contracts') || lowerSelect.includes('contracts')) {
      if (resolvedTable === 'workers') {
        selectColumns.push(
          `(SELECT COALESCE(json_agg(json_build_object(
              'id', ct.id,
              'company_id', ct.company_id,
              'establishment_id', ct.establishment_id,
              'workplace_id', ct.workplace_id,
              'department_id', ct.department_id,
              'sector_id', ct.sector_id,
              'cost_center_id', ct.cost_center_id,
              'position_id', ct.position_id,
              'contract_type_id', ct.contract_type_id,
              'work_schedule_id', (SELECT cws.work_shift_id FROM public.contract_work_shifts cws WHERE cws.contract_id = ct.id ORDER BY cws.valid_from DESC LIMIT 1),
              'registration_number', ct.registration_number,
              'admission_date', to_char(ct.admission_date, 'YYYY-MM-DD'),
              'termination_date', to_char(ct.termination_date, 'YYYY-MM-DD'),
              'base_salary', ct.base_salary,
              'monthly_hours', ct.monthly_hours,
              'weekly_hours', ct.weekly_hours,
              'regime', ct.regime,
              'overtime_regime', ct.overtime_regime,
              'is_telework', ct.is_telework,
              'receives_advance', ct.receives_advance,
              'status', ct.status,
              'companies', (SELECT json_build_object('id', comp.id, 'corporate_name', comp.corporate_name, 'trade_name', comp.trade_name, 'cnpj', comp.cnpj) FROM public.companies comp WHERE comp.id = ct.company_id),
              'positions', (SELECT json_build_object('id', pos.id, 'title', pos.title, 'cbo', pos.cbo) FROM public.positions pos WHERE pos.id = ct.position_id),
              'departments', (SELECT json_build_object('id', dep.id, 'name', dep.name, 'code', dep.code) FROM public.departments dep WHERE dep.id = ct.department_id),
              'employee_scales', (
                SELECT COALESCE(json_agg(json_build_object(
                  'id', cws.id,
                  'contract_id', cws.contract_id,
                  'work_schedule_id', cws.work_shift_id,
                  'work_schedule_name', ws.name,
                  'cycle_type', COALESCE(
                    NULLIF(cws.cycle_type, ''),
                    CASE
                      WHEN ws.shift_type IN ('ROTATING_12X36', 'SHIFT_12X36') THEN '12X36'
                      WHEN ws.shift_type = 'ROTATING_24X48' THEN '24X48'
                      ELSE 'WEEKLY'
                    END
                  ),
                  'worked_days', COALESCE(cws.worked_days, CASE WHEN ws.shift_type IN ('ROTATING_12X36', 'SHIFT_12X36') THEN 1 WHEN ws.shift_type = 'ROTATING_6X1' THEN 6 ELSE NULL END),
                  'free_days', COALESCE(cws.free_days, CASE WHEN ws.shift_type IN ('ROTATING_12X36', 'SHIFT_12X36') THEN 1 WHEN ws.shift_type = 'ROTATING_6X1' THEN 1 ELSE NULL END),
                  'weekly_schedule', COALESCE(
                    cws.weekly_schedule,
                    (SELECT jsonb_agg((elem->>'day')::int ORDER BY (elem->>'day')::int)
                     FROM jsonb_array_elements(COALESCE(ws.shifts, ws.schedule_data, '[]'::jsonb)) elem
                     WHERE COALESCE((elem->>'is_working_day')::boolean, false) = true)
                  ),
                  'start_date', to_char(cws.valid_from, 'YYYY-MM-DD'),
                  'end_date', to_char(cws.valid_to, 'YYYY-MM-DD')
                ) ORDER BY cws.valid_from DESC), '[]'::json)
                FROM public.contract_work_shifts cws
                LEFT JOIN public.work_shifts ws ON ws.id = cws.work_shift_id
                WHERE cws.contract_id = ct.id
              )
            ) ORDER BY (ct.status = 'ACTIVE') DESC, ct.admission_date DESC), '[]'::json)
            FROM public.contracts ct WHERE ct.worker_id = "root".id AND ct.deleted_at IS NULL) AS employment_contracts`
        );
      } else {
        selectColumns.push(
          `(SELECT json_build_object(
              'id', ct.id,
              'company_id', ct.company_id,
              'status', ct.status,
              'base_salary', ct.base_salary,
              'admission_date', to_char(ct.admission_date, 'YYYY-MM-DD'),
              'termination_date', to_char(ct.termination_date, 'YYYY-MM-DD'),
              'contract_type', COALESCE(
                (SELECT ctype.name FROM public.contract_types ctype WHERE ctype.id = ct.contract_type_id),
                ct.regime
              ),
              'overtime_regime', ct.overtime_regime,
              'registration_number', ct.registration_number,
              'companies', (SELECT json_build_object(
                              'id', comp.id,
                              'corporate_name', comp.corporate_name,
                              'trade_name', comp.trade_name,
                              'cnpj', comp.cnpj
                            )
                            FROM public.companies comp WHERE comp.id = ct.company_id),
              'positions', (SELECT json_build_object('id', pos.id, 'title', pos.title, 'cbo', pos.cbo)
                            FROM public.positions pos WHERE pos.id = ct.position_id),
              'departments', (SELECT json_build_object('id', dep.id, 'name', dep.name)
                              FROM public.departments dep WHERE dep.id = ct.department_id),
              'cost_centers', (SELECT json_build_object('id', cc.id, 'name', cc.name, 'code', cc.code)
                               FROM public.cost_centers cc WHERE cc.id = ct.cost_center_id),
              'workers', (SELECT json_build_object(
                            'id', w.id,
                            'full_name', w.full_name,
                            'cpf', w.cpf,
                            'requires_time_punch', COALESCE(w.requires_time_punch, TRUE),
                            'birth_date', to_char(w.birth_date, 'YYYY-MM-DD'),
                            'person_id', w.id,
                            'esocial_matricula', ct.registration_number,
                            'pis_pasep', COALESCE(w.pis_pasep, w.pis),
                            'bank_code', w.bank_code,
                            'bank_name', w.bank_name,
                            'agency', NULLIF(SPLIT_PART(COALESCE(w.bank_agency, ''), '-', 1), ''),
                            'agency_digit', NULLIF(SPLIT_PART(COALESCE(w.bank_agency, ''), '-', 2), ''),
                            'account_number', NULLIF(SPLIT_PART(COALESCE(w.bank_account, ''), '-', 1), ''),
                            'account_digit', NULLIF(SPLIT_PART(COALESCE(w.bank_account, ''), '-', 2), ''),
                            'account_type', COALESCE(w.bank_account_type, 'CORRENTE'),
                            'pix_key', w.pix_key,
                            'pix_type', w.pix_key_type,
                            'people', json_build_object(
                              'id', w.id,
                              'full_name', w.full_name,
                              'cpf', w.cpf,
                              'birth_date', to_char(w.birth_date, 'YYYY-MM-DD')
                            )
                          )
                          FROM public.workers w WHERE w.id = ct.worker_id)
            )
            FROM public.contracts ct
            WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid) AS employment_contracts`
        );
      }
    }

    // 4.1 Relação com payslip_items (para payslips)
    if (lowerSelect.includes('payslip_items') && resolvedTable === 'payslips') {
      selectColumns.push(
        `(SELECT COALESCE(json_agg(json_build_object(
            'id', pi.id,
            'rubric_id', pi.rubric_id,
            'reference', pi.reference,
            'amount', pi.amount,
            'type', pi.type,
            'payroll_rubrics', json_build_object(
              'id', pi.rubric_id,
              'code', COALESCE(r.code, pi.rubric_code),
              'name', COALESCE(r.name, pi.rubric_name)
            )
          ) ORDER BY COALESCE(r.calculation_order, 999), COALESCE(r.code, pi.rubric_code)), '[]'::json)
          FROM public.payslip_items pi
          LEFT JOIN public.rubrics r ON r.id = pi.rubric_id
          WHERE pi.payslip_id = "root".id) AS payslip_items`
      );
    }

    // 5. Relação com payroll_rubrics / rubrics
    if (lowerSelect.includes('payroll_rubrics') || lowerSelect.includes('rubrics')) {
      selectColumns.push(
        `(SELECT json_build_object('id', r.id, 'code', r.code, 'name', r.name, 'type', r.type, 'calculation_form', r.calculation_form)
          FROM public.rubrics r
          WHERE r.id = (to_jsonb("root".*) ->> 'rubric_id')::uuid) AS payroll_rubrics`
      );
    }

    // 6. Relação com departments
    if (lowerSelect.includes('departments')) {
      selectColumns.push(
        `(SELECT json_build_object('id', d.id, 'name', d.name, 'code', d.code)
          FROM public.departments d
          WHERE d.id = COALESCE(
            (to_jsonb("root".*) ->> 'department_id')::uuid,
            (SELECT ct.department_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
          )) AS departments`
      );
    }

    // 7. Relação com positions
    if (lowerSelect.includes('positions')) {
      selectColumns.push(
        `(SELECT json_build_object('id', pos.id, 'title', pos.title, 'cbo', pos.cbo)
          FROM public.positions pos
          WHERE pos.id = COALESCE(
            (to_jsonb("root".*) ->> 'position_id')::uuid,
            (SELECT ct.position_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
          )) AS positions`
      );
    }

    // 8. Relação com cost_centers
    if (lowerSelect.includes('cost_centers')) {
      selectColumns.push(
        `(SELECT json_build_object('id', cc.id, 'name', cc.name, 'code', cc.code)
          FROM public.cost_centers cc
          WHERE cc.id = COALESCE(
            (to_jsonb("root".*) ->> 'cost_center_id')::uuid,
            (SELECT ct.cost_center_id FROM public.contracts ct WHERE ct.id = (to_jsonb("root".*) ->> 'contract_id')::uuid)
          )) AS cost_centers`
      );
    }

    // 9. Relação com time_devices
    if (lowerSelect.includes('time_devices')) {
      selectColumns.push(
        `(SELECT json_build_object('id', td.id, 'name', td.name, 'model', td.model, 'serial_number', td.serial_number)
          FROM public.time_devices td
          WHERE td.id = (to_jsonb("root".*) ->> 'device_id')::uuid) AS time_devices`
      );
    }

    // 10. Relação com timesheets / timesheet_closures
    if (lowerSelect.includes('timesheets')) {
      selectColumns.push(
        `(SELECT json_build_object(
            'id', tc.id,
            'period_start', tc.period_start,
            'period_end', tc.period_end,
            'status', tc.status,
            'year', tc.year,
            'month', tc.month
          )
          FROM public.timesheet_closures tc
          WHERE tc.id = COALESCE(
            (to_jsonb("root".*) ->> 'timesheet_id')::uuid,
            "root".id
          )) AS timesheets`
      );
    }

    // 11. Relação com vacation_vesting_periods / vacation_periods
    if (lowerSelect.includes('vacation_vesting_periods') || lowerSelect.includes('vacation_periods')) {
      selectColumns.push(
        `(SELECT json_build_object(
            'id', vp.id,
            'start_date', COALESCE(vp.start_date, vp.acquisition_start),
            'end_date', COALESCE(vp.end_date, vp.acquisition_end),
            'concessive_start_date', COALESCE(vp.concessive_start_date, vp.acquisition_end),
            'concessive_end_date', COALESCE(vp.concessive_end_date, vp.concessive_end),
            'earned_days', COALESCE(vp.earned_days, vp.days_accrued),
            'taken_days', COALESCE(vp.taken_days, vp.days_taken),
            'remaining_days', COALESCE(vp.remaining_days, vp.days_remaining),
            'contract_id', vp.contract_id,
            'company_id', vp.company_id,
            'worker_id', vp.worker_id,
            'employment_contracts', (
              SELECT json_build_object(
                'id', ct.id,
                'company_id', ct.company_id,
                'workers', (
                  SELECT json_build_object(
                    'id', w.id,
                    'full_name', w.full_name,
                    'cpf', w.cpf,
                    'people', json_build_object('id', w.id, 'full_name', w.full_name, 'cpf', w.cpf)
                  )
                  FROM public.workers w WHERE w.id = ct.worker_id
                )
              )
              FROM public.contracts ct WHERE ct.id = vp.contract_id
            )
          )
          FROM public.vacation_periods vp
          WHERE vp.id = COALESCE(
            (to_jsonb("root".*) ->> 'vacation_period_id')::uuid,
            (to_jsonb("root".*) ->> 'vesting_period_id')::uuid
          )) AS vacation_vesting_periods`
      );
    }

    // 12. Relação com permissions (para role_permissions)
    if (lowerSelect.includes('permissions') && resolvedTable !== 'permissions') {
      selectColumns.push(
        `(SELECT json_build_object(
            'id', perm.id,
            'name', perm.name,
            'slug', perm.slug,
            'module', COALESCE(perm.module, perm.category),
            'category', perm.category,
            'description', perm.description
          )
          FROM public.permissions perm
          WHERE perm.id = (to_jsonb("root".*) ->> 'permission_id')::uuid) AS permissions`
      );
    }

    // 13. Relação com roles (para tenant_users)
    if (lowerSelect.includes('roles') && resolvedTable !== 'roles') {
      selectColumns.push(
        `(SELECT json_build_object(
            'id', rl.id,
            'name', rl.name,
            'slug', rl.slug,
            'description', rl.description,
            'is_system', rl.is_system
          )
          FROM public.roles rl
          WHERE rl.id = (to_jsonb("root".*) ->> 'role_id')::uuid) AS roles`
      );
    }

    // Extrai e traduz filtros da query
    const conditions: string[] = [];
    const values: any[] = [];
    let idx = 1;

    for (const [k, v] of Object.entries(query)) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue;

      // Ignora chaves com ponto que referenciam relações secundárias
      if (k.includes('.')) continue;

      // 1. Tratamento de filtro especial __or (ex.: __or=company_id.eq.UUID,company_id.is.null)
      if (k === '__or') {
        const orParts: string[] = [];
        const rawParts = String(v).split(',');

        for (const part of rawParts) {
          const trimmed = part.trim();
          if (trimmed.endsWith('.is.null')) {
            const col = trimmed.replace('.is.null', '').replace(/[^a-zA-Z0-9_]/g, '');
            if (col) orParts.push(`"root"."${col}" IS NULL`);
          } else if (trimmed.includes('.eq.')) {
            const [colRaw, valRaw] = trimmed.split('.eq.');
            const col = (colRaw || '').replace(/[^a-zA-Z0-9_]/g, '');
            if (col && valRaw !== undefined) {
              orParts.push(`"root"."${col}" = $${idx}`);
              values.push(valRaw);
              idx++;
            }
          }
        }

        if (orParts.length > 0) {
          conditions.push(`(${orParts.join(' OR ')})`);
        }
        continue;
      }

      // 2. Operador __in (ex.: code__in=801,802,150)
      if (k.endsWith('__in')) {
        const col = k.replace('__in', '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          const inVals = String(v).split(',').map((s) => s.trim());
          conditions.push(`"root"."${col}" = ANY($${idx})`);
          values.push(inVals);
          idx++;
        }
        continue;
      }

      // 3. Operador __gte (ex.: date__gte=2026-01-01)
      if (k.endsWith('__gte')) {
        const col = k.replace('__gte', '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" >= $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }

      // 4. Operador __lte (ex.: date__lte=2026-12-31)
      if (k.endsWith('__lte')) {
        const col = k.replace('__lte', '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" <= $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }

      // 5. Operador __is (ex.: deleted_at__is=null)
      if (k.endsWith('__is')) {
        const col = k.replace('__is', '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          if (String(v).toLowerCase() === 'null') {
            conditions.push(`"root"."${col}" IS NULL`);
          } else {
            conditions.push(`"root"."${col}" = $${idx}`);
            values.push(String(v));
            idx++;
          }
        }
        continue;
      }

      // 6. Operador __is_not / __not_is (ex.: deleted_at__is_not=null)
      if (k.endsWith('__is_not') || k.endsWith('__not_is')) {
        const col = k.replace(/__(is_not|not_is)$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col && String(v).toLowerCase() === 'null') {
          conditions.push(`"root"."${col}" IS NOT NULL`);
        }
        continue;
      }

      // 6.1 Operadores __not_eq e __neq (ex.: category__not_eq=OVERTIME)
      if (k.endsWith('__not_eq') || k.endsWith('__neq')) {
        const col = k.replace(/__(not_eq|neq)$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`("root"."${col}" IS NULL OR "root"."${col}" <> $${idx})`);
          values.push(String(v));
          idx++;
        }
        continue;
      }

      // 6.2 Operadores __gt, __lt, __ilike, __like
      if (k.endsWith('__gt')) {
        const col = k.replace(/__gt$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" > $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }
      if (k.endsWith('__lt')) {
        const col = k.replace(/__lt$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" < $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }
      if (k.endsWith('__ilike')) {
        const col = k.replace(/__ilike$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" ILIKE $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }
      if (k.endsWith('__like')) {
        const col = k.replace(/__like$/, '').replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          conditions.push(`"root"."${col}" LIKE $${idx}`);
          values.push(String(v));
          idx++;
        }
        continue;
      }

      // 7. Filtros padrão por coluna
      const colName = k.replace(/[^a-zA-Z0-9_]/g, '');
      if (!colName) continue;

      let val = String(v);
      let op = '=';

      if (val.startsWith('eq.')) {
        val = val.substring(3);
      } else if (val.startsWith('neq.')) {
        op = '<>';
        val = val.substring(4);
      } else if (val.startsWith('ilike.')) {
        op = 'ILIKE';
        val = `%${val.substring(6)}%`;
      }

      if (resolvedTable === 'workers' && colName === 'company_id') {
        conditions.push(`("root"."company_id" = $${idx} OR EXISTS (SELECT 1 FROM public.contracts ct WHERE ct.worker_id = "root".id AND ct.company_id = $${idx}))`);
        values.push(val);
        idx++;
        continue;
      }

      if (resolvedTable === 'rubrics' && colName === 'tenant_id') {
        conditions.push(`("root"."tenant_id" = $${idx} OR "root"."tenant_id" IS NULL)`);
        values.push(val);
        idx++;
        continue;
      }

      let finalCol = colName;
      let finalVal = val;
      if (resolvedTable === 'rubrics' && colName === 'is_active') {
        finalCol = 'status';
        finalVal = (finalVal === 'false' || finalVal === '0') ? 'RETIRED' : 'ACTIVE';
      } else if (resolvedTable === 'companies' && colName === 'is_active') {
        finalCol = 'status';
        finalVal = (finalVal === 'false' || finalVal === '0') ? 'INACTIVE' : 'ACTIVE';
      } else if ((resolvedTable === 'payslips' || resolvedTable === 'payroll_variable_events') && colName === 'period_id') {
        finalCol = 'payroll_period_id';
      } else if (resolvedTable === 'payroll_variable_events' && colName === 'amount') {
        finalCol = 'manual_value';
      }

      conditions.push(`"root"."${finalCol}" ${op} $${idx}`);
      values.push(finalVal);
      idx++;
    }

    // Ordenação (suporta 1 ou múltiplas colunas separadas por vírgula, ex.: "module, name:asc")
    let orderByClause = '';
    if (query.order && typeof query.order === 'string') {
      const lastColonIdx = query.order.lastIndexOf(':');
      let defaultDir = 'ASC';
      let colsRaw = query.order;
      if (lastColonIdx !== -1 && !query.order.slice(lastColonIdx + 1).includes(',')) {
        const possibleDir = query.order.slice(lastColonIdx + 1).trim().toLowerCase();
        if (possibleDir === 'desc' || possibleDir === 'asc') {
          defaultDir = possibleDir === 'desc' ? 'DESC' : 'ASC';
          colsRaw = query.order.slice(0, lastColonIdx);
        }
      }

      const orderParts: string[] = [];
      for (const rawPart of colsRaw.split(',')) {
        const [partCol, partDir] = rawPart.trim().split(':');
        const cleanCol = (partCol || '').replace(/[^a-zA-Z0-9_]/g, '');
        const cleanDir = partDir ? (partDir.trim().toLowerCase() === 'desc' ? 'DESC' : 'ASC') : defaultDir;
        if (cleanCol) {
          if (resolvedTable === 'vacation_periods' && cleanCol === 'start_date') {
            orderParts.push(`COALESCE("root"."start_date", "root"."acquisition_start") ${cleanDir}`);
          } else if (resolvedTable === 'vacation_periods' && cleanCol === 'end_date') {
            orderParts.push(`COALESCE("root"."end_date", "root"."acquisition_end") ${cleanDir}`);
          } else if (resolvedTable === 'payroll_fixed_events' && cleanCol === 'start_date') {
            orderParts.push(`COALESCE("root"."start_date", "root"."valid_from") ${cleanDir}`);
          } else {
            orderParts.push(`"root"."${cleanCol}" ${cleanDir}`);
          }
        }
      }
      if (orderParts.length > 0) {
        orderByClause = `ORDER BY ${orderParts.join(', ')}`;
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT ${selectColumns.join(', ')} FROM public."${resolvedTable}" "root" ${whereClause} ${orderByClause} LIMIT $${idx};`;
    values.push(limitParam);

    try {
      const rows = await request.withContext(async (client) => {
        const { rows: result } = await client.query(sql, values);
        return result;
      });

      return reply.send({
        success: true,
        data: rows,
        count: rows.length,
      });
    } catch (err: any) {
      request.log.error(err, `[DATA_BRIDGE] Erro na consulta da tabela ${resolvedTable} (${table})`);
      return reply.status(500).send({
        success: false,
        error: `Erro ao consultar tabela ${table}: ${err.message}`,
      });
    }
  });

  // 2. Inserção Segura via Data Bridge
  app.post('/data/:table', async (request, reply) => {
    const { table } = request.params as { table: string };
    const resolvedTable = TABLE_ALIASES[table] || table;

    if (!ALLOWED_TABLES.has(resolvedTable)) {
      return reply.status(403).send({ success: false, error: 'Acesso negado à tabela.' });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto não inicializado.' });
    }

    if (LEGAL_PARAM_TABLES.has(resolvedTable) && request.user?.role !== 'system_admin') {
      const allowed = await request.withContext(async (client) => {
        const { rows } = await client.query(
          'SELECT public.has_permission($1::uuid, $2::text) AS ok;',
          [request.user!.tenant_id, 'manage_legal_parameters']
        );
        return rows[0]?.ok === true;
      });
      if (!allowed) {
        return reply.status(403).send({
          success: false,
          error: 'Acesso negado: perfil sem permissão manage_legal_parameters para alterar tabelas legais.',
        });
      }
    }

    const body = request.body as Record<string, any> | Record<string, any>[];
    if (!body || typeof body !== 'object') {
      return reply.status(400).send({ success: false, error: 'Corpo da requisição inválido.' });
    }

    const isBatch = Array.isArray(body);
    const rawItems = isBatch ? body : [body];

    if (rawItems.length === 0) {
      return reply.status(201).send({ success: true, data: [] });
    }

    const contractInsertWorkScheduleIds = resolvedTable === 'contracts'
      ? rawItems.map((item) => (item && typeof item === 'object' ? item.work_schedule_id || null : null))
      : [];

    const normalizedItems = rawItems.map((item) =>
      normalizeWriteRecord(resolvedTable, item && typeof item === 'object' ? item : {}, request.user!.tenant_id, true)
    );

    const colSet = new Set<string>();
    for (const item of normalizedItems) {
      for (const k of Object.keys(item)) {
        const cleanCol = k.replace(/[^a-zA-Z0-9_]/g, '');
        if (cleanCol) colSet.add(cleanCol);
      }
    }
    const cols = Array.from(colSet);
    if (cols.length === 0) {
      return reply.status(400).send({ success: false, error: 'Nenhuma coluna válida para inserção.' });
    }

    const colListSql = cols.map((c) => `"${c}"`).join(', ');
    const CHUNK_SIZE = Math.max(1, Math.min(500, Math.floor(30000 / cols.length)));

    try {
      const createdRows = await request.withContext(async (client) => {
        const inserted: any[] = [];
        for (let start = 0; start < normalizedItems.length; start += CHUNK_SIZE) {
          const chunk = normalizedItems.slice(start, start + CHUNK_SIZE);
          const vals: any[] = [];
          const rowPlaceholders: string[] = [];
          let paramIdx = 1;

          for (const row of chunk) {
            const ph: string[] = [];
            for (const c of cols) {
              ph.push(`$${paramIdx++}`);
              vals.push(row[c] === undefined ? null : row[c]);
            }
            rowPlaceholders.push(`(${ph.join(', ')})`);
          }

          const sql = `INSERT INTO public."${resolvedTable}" (${colListSql})
                       VALUES ${rowPlaceholders.join(', ')}
                       RETURNING *;`;
          const { rows } = await client.query(sql, vals);
          inserted.push(...rows);
        }

        if (resolvedTable === 'contracts') {
          for (let i = 0; i < inserted.length; i++) {
            const createdContract = inserted[i];
            const shiftId = contractInsertWorkScheduleIds[i];
            if (shiftId && createdContract?.id) {
              await client.query(
                `INSERT INTO public.contract_work_shifts (id, tenant_id, contract_id, work_shift_id, valid_from)
                 VALUES ($1::uuid, $2::uuid, $1::uuid, $3::uuid, COALESCE($4::date, CURRENT_DATE))
                 ON CONFLICT (id) DO UPDATE SET work_shift_id = EXCLUDED.work_shift_id;`,
                [createdContract.id, request.user!.tenant_id, shiftId, createdContract.admission_date || null]
              );
            }
            if (createdContract?.worker_id && createdContract?.id) {
              await client.query(
                `UPDATE public.workers
                 SET contract_id = COALESCE(contract_id, $1::uuid),
                     company_id = COALESCE(company_id, $2::uuid),
                     updated_at = NOW()
                 WHERE id = $3::uuid AND tenant_id = $4::uuid;`,
                [createdContract.id, createdContract.company_id, createdContract.worker_id, request.user!.tenant_id]
              );
            }
            if (Number(createdContract?.base_salary || 0) > 0 && createdContract?.id) {
              await client.query(
                `INSERT INTO public.contract_salaries (tenant_id, contract_id, effective_date, amount, reason)
                 SELECT $1::uuid, $2::uuid, COALESCE($3::date, CURRENT_DATE), $4::numeric, 'Salário Inicial / Admissão'
                 WHERE NOT EXISTS (
                   SELECT 1 FROM public.contract_salaries WHERE contract_id = $2::uuid
                 );`,
                [request.user!.tenant_id, createdContract.id, createdContract.admission_date || null, createdContract.base_salary]
              );
            }
          }
        }

        return inserted;
      });

      return reply.status(201).send({
        success: true,
        data: isBatch ? createdRows : createdRows[0],
      });
    } catch (err: any) {
      return reply.status(400).send({ success: false, error: err.message });
    }
  });

  // 2.1 Upsert Seguro via Data Bridge
  app.post('/data/:table/upsert', async (request, reply) => {
    const { table } = request.params as { table: string };
    const resolvedTable = TABLE_ALIASES[table] || table;

    if (!ALLOWED_TABLES.has(resolvedTable)) {
      return reply.status(403).send({ success: false, error: 'Acesso negado à tabela.' });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    if (LEGAL_PARAM_TABLES.has(resolvedTable) && request.user?.role !== 'system_admin') {
      const allowed = await request.withContext(async (client) => {
        const { rows } = await client.query(
          'SELECT public.has_permission($1::uuid, $2::text) AS ok;',
          [request.user!.tenant_id, 'manage_legal_parameters']
        );
        return rows[0]?.ok === true;
      });
      if (!allowed) {
        return reply.status(403).send({
          success: false,
          error: 'Acesso negado: perfil sem permissão manage_legal_parameters para alterar tabelas legais.',
        });
      }
    }

    const rawBody = request.body as Record<string, any> | Record<string, any>[];
    const unwrapped = !Array.isArray(rawBody) && rawBody?.data && typeof rawBody.data === 'object'
      ? rawBody.data
      : rawBody;
    const explicitConflict = (!Array.isArray(rawBody) ? rawBody?.onConflict : undefined) || (request.query as any)?.onConflict;

    const isBatch = Array.isArray(unwrapped);
    const rawItems = isBatch ? unwrapped : [unwrapped];

    if (rawItems.length === 0) {
      return reply.status(200).send({ success: true, data: [] });
    }

    const normalizedItems = rawItems.map((item) =>
      normalizeWriteRecord(resolvedTable, item && typeof item === 'object' ? item : {}, request.user?.tenant_id, false)
    );

    const firstRow = normalizedItems[0] || {};
    const rawConflict =
      typeof explicitConflict === 'string' && explicitConflict.trim().length > 0
        ? explicitConflict
        : firstRow.id
        ? 'id'
        : resolvedTable === 'terminations'
        ? 'contract_id'
        : 'id';

    const conflictCols = rawConflict
      .split(',')
      .map((c: string) => c.trim().replace(/[^a-zA-Z0-9_]/g, ''))
      .filter(Boolean);

    if (conflictCols.length === 0) {
      conflictCols.push('id');
    }

    const colSet = new Set<string>();
    for (const item of normalizedItems) {
      for (const k of Object.keys(item)) {
        const cleanCol = k.replace(/[^a-zA-Z0-9_]/g, '');
        if (cleanCol) colSet.add(cleanCol);
      }
    }
    const cols = Array.from(colSet);
    const updateCols = cols.filter((c) => !conflictCols.includes(c) && c !== 'id' && c !== 'created_at');
    const updateClauses = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
    const conflictTargetSql = conflictCols.map((c) => `"${c}"`).join(', ');
    const colListSql = cols.map((c) => `"${c}"`).join(', ');
    const CHUNK_SIZE = Math.max(1, Math.min(500, Math.floor(30000 / Math.max(1, cols.length))));

    try {
      const savedRows = await request.withContext(async (client) => {
        const results: any[] = [];
        for (let start = 0; start < normalizedItems.length; start += CHUNK_SIZE) {
          const chunk = normalizedItems.slice(start, start + CHUNK_SIZE);
          const vals: any[] = [];
          const rowPlaceholders: string[] = [];
          let paramIdx = 1;

          for (const row of chunk) {
            const ph: string[] = [];
            for (const c of cols) {
              ph.push(`$${paramIdx++}`);
              vals.push(row[c] === undefined ? null : row[c]);
            }
            rowPlaceholders.push(`(${ph.join(', ')})`);
          }

          const sql = `
            INSERT INTO public."${resolvedTable}" (${colListSql})
            VALUES ${rowPlaceholders.join(', ')}
            ON CONFLICT (${conflictTargetSql}) DO UPDATE SET ${updateClauses.length > 0 ? updateClauses : `"${conflictCols[0]}" = EXCLUDED."${conflictCols[0]}"`}
            RETURNING *;
          `;
          const { rows } = await client.query(sql, vals);
          results.push(...rows);
        }
        return results;
      });

      return reply.status(200).send({
        success: true,
        data: isBatch ? savedRows : savedRows[0],
      });
    } catch (err: any) {
      return reply.status(400).send({ success: false, error: err.message });
    }
  });

  // 3. Atualização Segura via Data Bridge
  app.patch('/data/:table', async (request, reply) => {
    const { table } = request.params as { table: string };
    const resolvedTable = TABLE_ALIASES[table] || table;

    if (!ALLOWED_TABLES.has(resolvedTable)) {
      return reply.status(403).send({ success: false, error: 'Acesso negado à tabela.' });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    if (LEGAL_PARAM_TABLES.has(resolvedTable) && request.user?.role !== 'system_admin') {
      const allowed = await request.withContext(async (client) => {
        const { rows } = await client.query(
          'SELECT public.has_permission($1::uuid, $2::text) AS ok;',
          [request.user!.tenant_id, 'manage_legal_parameters']
        );
        return rows[0]?.ok === true;
      });
      if (!allowed) {
        return reply.status(403).send({
          success: false,
          error: 'Acesso negado: perfil sem permissão manage_legal_parameters para alterar tabelas legais.',
        });
      }
    }

    const body = request.body as Record<string, any>;
    const updateData = body?.data || body;
    const filters = body?.filters || {};

    if (!updateData || typeof updateData !== 'object') {
      return reply.status(400).send({ success: false, error: 'Dados para atualização não fornecidos.' });
    }

    if ((resolvedTable === 'payslips' || resolvedTable === 'payroll_variable_events') && updateData.period_id !== undefined) {
      if (!updateData.payroll_period_id) updateData.payroll_period_id = updateData.period_id;
      delete updateData.period_id;
    }
    if (resolvedTable === 'payroll_variable_events' && updateData.amount !== undefined) {
      if (updateData.manual_value === undefined) updateData.manual_value = updateData.amount;
      delete updateData.amount;
    }
    if (resolvedTable === 'rubrics' && updateData.is_active !== undefined) {
      if (!updateData.status) updateData.status = updateData.is_active ? 'ACTIVE' : 'RETIRED';
      delete updateData.is_active;
    }
    if (resolvedTable === 'vacation_schedules') {
      if (updateData.vesting_period_id && !updateData.vacation_period_id) {
        updateData.vacation_period_id = updateData.vesting_period_id;
      }
      if (updateData.days_taken !== undefined && updateData.days_count === undefined) {
        updateData.days_count = updateData.days_taken;
      }
      if (updateData.cash_allowance_days !== undefined && updateData.sell_days_count === undefined) {
        updateData.sell_days_count = updateData.cash_allowance_days;
      }
    }
    if (resolvedTable === 'vacation_periods') {
      if (updateData.start_date && !updateData.acquisition_start) {
        updateData.acquisition_start = updateData.start_date;
      }
      if (updateData.end_date && !updateData.acquisition_end) {
        updateData.acquisition_end = updateData.end_date;
      }
      if (updateData.concessive_end_date && !updateData.concessive_end) {
        updateData.concessive_end = updateData.concessive_end_date;
      }
      if (updateData.earned_days !== undefined && updateData.days_accrued === undefined) {
        updateData.days_accrued = updateData.earned_days;
      }
      if (updateData.taken_days !== undefined && updateData.days_taken === undefined) {
        updateData.days_taken = updateData.taken_days;
      }
      if (updateData.remaining_days !== undefined && updateData.days_remaining === undefined) {
        updateData.days_remaining = updateData.remaining_days;
      }
    }
    if (resolvedTable === 'employee_documents') {
      if (updateData.document_type && !updateData.category) {
        updateData.category = updateData.document_type;
      }
      if (updateData.requires_employee_signature !== undefined && updateData.requires_signature === undefined) {
        updateData.requires_signature = updateData.requires_employee_signature;
      }
    }

    if (resolvedTable === 'document_templates' && Array.isArray(updateData.variables)) {
      updateData.variables = JSON.stringify(updateData.variables);
    }
    if (resolvedTable === 'time_period_closures' && updateData.summary && typeof updateData.summary === 'object') {
      updateData.summary = JSON.stringify(updateData.summary);
    }
    if (resolvedTable === 'work_shifts') {
      normalizeWorkShiftFields(updateData);
    }
    if (resolvedTable === 'employee_deductions') {
      normalizeEmployeeDeductionFields(updateData);
    }
    if (resolvedTable === 'workers') {
      normalizeWorkerFields(updateData);
    }
    let syncContractShiftId: string | null = null;
    if (resolvedTable === 'contracts') {
      if (updateData.status === 'INACTIVE') {
        updateData.status = 'TERMINATED';
      }
      if (updateData.esocial_matricula !== undefined) {
        if (!updateData.registration_number && String(updateData.esocial_matricula || '').trim() !== '') {
          updateData.registration_number = String(updateData.esocial_matricula).trim();
        }
        delete updateData.esocial_matricula;
      }
      if (
        updateData.registration_number === null ||
        (typeof updateData.registration_number === 'string' && updateData.registration_number.trim() === '')
      ) {
        delete updateData.registration_number;
      }
      if (updateData.work_schedule_id !== undefined) {
        syncContractShiftId = updateData.work_schedule_id || null;
        delete updateData.work_schedule_id;
      }
      if (updateData.allow_cumulative_hazard_allowances !== undefined) {
        delete updateData.allow_cumulative_hazard_allowances;
      }
    }
    if (resolvedTable === 'contract_work_shifts') {
      if (updateData.work_schedule_id !== undefined) {
        if (!updateData.work_shift_id) updateData.work_shift_id = updateData.work_schedule_id;
        delete updateData.work_schedule_id;
      }
      if (updateData.start_date !== undefined) {
        if (!updateData.valid_from) updateData.valid_from = updateData.start_date;
        delete updateData.start_date;
      }
      if (updateData.end_date !== undefined) {
        if (updateData.valid_to === undefined) updateData.valid_to = updateData.end_date;
        delete updateData.end_date;
      }
      if (Array.isArray(updateData.weekly_schedule)) {
        updateData.weekly_schedule = JSON.stringify(updateData.weekly_schedule);
      }
    }

    const setClauses: string[] = [];
    const values: any[] = [];
    let idx = 1;

    Object.entries(updateData).forEach(([k, v]) => {
      const col = k.replace(/[^a-zA-Z0-9_]/g, '');
      if (col && col !== 'id' && col !== 'created_at') {
        setClauses.push(`"${col}" = $${idx}`);
        values.push(v);
        idx++;
      }
    });

    if (setClauses.length === 0) {
      return reply.status(400).send({ success: false, error: 'Nenhuma coluna válida para atualização.' });
    }

    const whereConditions: string[] = [];
    Object.entries(filters).forEach(([k, v]) => {
      if (k.endsWith('__in')) {
        const col = k.slice(0, -4).replace(/[^a-zA-Z0-9_]/g, '');
        const list = Array.isArray(v)
          ? v
          : String(v || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
        if (col && list.length > 0) {
          const ph = list.map((item) => {
            values.push(item);
            return `$${idx++}`;
          });
          whereConditions.push(`"${col}" IN (${ph.join(', ')})`);
        }
      } else if (k.endsWith('__is')) {
        const col = k.slice(0, -4).replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          if (v === null || String(v).toLowerCase() === 'null') {
            whereConditions.push(`"${col}" IS NULL`);
          } else {
            whereConditions.push(`"${col}" IS NOT NULL`);
          }
        }
      } else if (k.endsWith('__neq')) {
        const col = k.slice(0, -5).replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          whereConditions.push(`"${col}" <> $${idx}`);
          values.push(v);
          idx++;
        }
      } else {
        const col = k.replace(/[^a-zA-Z0-9_]/g, '');
        if (col) {
          whereConditions.push(`"${col}" = $${idx}`);
          values.push(v);
          idx++;
        }
      }
    });

    const whereSql = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    const sql = `UPDATE public."${resolvedTable}" SET ${setClauses.join(', ')} ${whereSql} RETURNING *;`;

    try {
      const updated = await request.withContext(async (client) => {
        const { rows } = await client.query(sql, values);
        if (resolvedTable === 'contracts' && syncContractShiftId && rows[0]?.id) {
          await client.query(
            `INSERT INTO public.contract_work_shifts (id, tenant_id, contract_id, work_shift_id, valid_from)
             VALUES ($1::uuid, $2::uuid, $1::uuid, $3::uuid, COALESCE($4::date, CURRENT_DATE))
             ON CONFLICT (id) DO UPDATE SET work_shift_id = EXCLUDED.work_shift_id`,
            [rows[0].id, request.user!.tenant_id, syncContractShiftId, rows[0].admission_date || null]
          );
        }
        return rows;
      });
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      return reply.status(400).send({ success: false, error: err.message });
    }
  });

  // 4. Exclusão Segura via Data Bridge
  app.delete('/data/:table', async (request, reply) => {
    const { table } = request.params as { table: string };
    const resolvedTable = TABLE_ALIASES[table] || table;

    if (!ALLOWED_TABLES.has(resolvedTable)) {
      return reply.status(403).send({ success: false, error: 'Acesso negado à tabela.' });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    if (LEGAL_PARAM_TABLES.has(resolvedTable) && request.user?.role !== 'system_admin') {
      const allowed = await request.withContext(async (client) => {
        const { rows } = await client.query(
          'SELECT public.has_permission($1::uuid, $2::text) AS ok;',
          [request.user!.tenant_id, 'manage_legal_parameters']
        );
        return rows[0]?.ok === true;
      });
      if (!allowed) {
        return reply.status(403).send({
          success: false,
          error: 'Acesso negado: perfil sem permissão manage_legal_parameters para alterar tabelas legais.',
        });
      }
    }

    const query = request.query as Record<string, any>;
    const whereConditions: string[] = [];
    const values: any[] = [];
    let idx = 1;

    Object.entries(query).forEach(([k, v]) => {
      let col = k.replace(/[^a-zA-Z0-9_]/g, '');
      if (col) {
        if ((resolvedTable === 'payslips' || resolvedTable === 'payroll_variable_events') && col === 'period_id') {
          col = 'payroll_period_id';
        }
        whereConditions.push(`"${col}" = $${idx}`);
        values.push(v);
        idx++;
      }
    });

    if (whereConditions.length === 0) {
      return reply.status(400).send({ success: false, error: 'Condição WHERE obrigatória para exclusão.' });
    }

    const sql = `DELETE FROM public."${resolvedTable}" WHERE ${whereConditions.join(' AND ')} RETURNING *;`;

    try {
      const deleted = await request.withContext(async (client) => {
        const { rows } = await client.query(sql, values);
        return rows;
      });
      return reply.send({ success: true, data: deleted });
    } catch (err: any) {
      return reply.status(400).send({ success: false, error: err.message });
    }
  });

  // 5. Execução Controlada de RPC (Funções do Banco)
  app.post('/rpc/:functionName', async (request, reply) => {
    const { functionName } = request.params as { functionName: string };

    if (!ALLOWED_RPC.has(functionName)) {
      return reply.status(403).send({
        success: false,
        code: 'RPC_NOT_ALLOWED',
        error: `Execução da função '${functionName}' não autorizada.`,
      });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    const body = (request.body as Record<string, any>) || {};

    try {
      if (functionName === 'import_afd_punch_records') {
        if (request.user?.role !== 'system_admin') {
          const allowed = await request.withContext(async (client) => {
            const { rows } = await client.query(
              'SELECT public.has_permission($1::uuid, $2::text) AS ok;',
              [request.user!.tenant_id, 'manage_time_tracking']
            );
            return rows[0]?.ok === true;
          });
          if (!allowed) {
            return reply.status(403).send({
              success: false,
              error: 'Acesso negado: perfil sem permissão manage_time_tracking para importar arquivos AFD.',
            });
          }
        }

        const punchesArray = Array.isArray(body.p_punches) ? body.p_punches : [];
        const result = await request.withContext(async (client) => {
          const { rows } = await client.query(
            `SELECT public.import_afd_punch_records($1::uuid, $2::uuid, $3::uuid, $4::jsonb) AS res;`,
            [
              request.user!.tenant_id,
              body.p_company_id || null,
              body.p_device_id || null,
              JSON.stringify(punchesArray),
            ]
          );
          return rows[0]?.res;
        });

        return reply.send({ success: true, data: result });
      }

      const result = await request.withContext(async (client) => {
        const entries = Object.entries(body);
        const params: any[] = [];
        const placeholders = entries.map(([, val], i) => {
          if (val !== null && typeof val === 'object') {
            params.push(JSON.stringify(val));
            return `$${i + 1}::jsonb`;
          }
          params.push(val);
          return `$${i + 1}`;
        }).join(', ');
        const sql = `SELECT public."${functionName}"(${placeholders}) AS res;`;
        const { rows } = await client.query(sql, params);
        return rows[0]?.res;
      });

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      request.log.error(err, `[RPC_BRIDGE] Erro ao executar ${functionName}`);
      return reply.status(400).send({
        success: false,
        error: err.message || 'Erro na execução da função remota.',
      });
    }
  });
};
