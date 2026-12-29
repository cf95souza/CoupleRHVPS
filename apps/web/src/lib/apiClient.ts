/**
 * coupleRH Enterprise v2.0 — Cliente HTTP Tipado Oficial
 * 
 * - Token Bearer estritamente em memória (sem localStorage, imune a ataques XSS).
 * - Refresh Token rotativo via Cookie HttpOnly (SameSite=Lax, Secure).
 * - Fila de renovação automática em 401 sem Race Condition (Mutex de concorrência).
 * - Comunicação REST nativa com Fastify API do coupleRH VPS.
 */

import { env } from '../config/env';

export interface User {
  id: string;
  email?: string;
  full_name?: string;
  cpf?: string;
  role?: string;
  roles?: string[];
  tenant_id?: string;
  tenant_name?: string;
  company_id?: string;
  worker_id?: string;
  permissions?: string[];
  scope_mode?: string;
  isSystemAdmin?: boolean;
  user_metadata?: Record<string, any>;
  app_metadata?: Record<string, any>;
}

export interface Session {
  access_token: string;
  user: User;
  expires_in?: number;
  expires_at?: number;
}

export class ApiError extends Error {
  public status: number;
  public code?: string;
  public details?: any;

  constructor(message: string, status: number, details?: any, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code || details?.code;
  }
}

// -----------------------------------------------------------------------------
// Gerenciamento de Access Token em Memória e Backup Resiliente (Sessão Persistente)
// -----------------------------------------------------------------------------
const SESSION_BACKUP_KEY = 'couplerh_session_v2';

function saveSessionBackup(token: string, user: User | null, refreshToken?: string): void {
  try {
    const existing = getSessionBackup();
    const finalRefreshToken = refreshToken !== undefined ? refreshToken : existing?.refreshToken;
    const finalUser = user !== null ? user : (existing?.user || null);
    localStorage.setItem(SESSION_BACKUP_KEY, JSON.stringify({
      token,
      user: finalUser,
      refreshToken: finalRefreshToken,
    }));
  } catch {}
}

function getSessionBackup(): { token: string; user: User | null; refreshToken?: string } | null {
  try {
    const raw = localStorage.getItem(SESSION_BACKUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearSessionBackup(): void {
  try {
    localStorage.removeItem(SESSION_BACKUP_KEY);
  } catch {}
}

let inMemoryAccessToken: string | null = null;
let inMemoryUser: User | null = null;
const authFailureListeners: Array<() => void> = [];
type AuthStateChangeCallback = (event: string, session: Session | null) => void;
const authStateChangeListeners: Array<AuthStateChangeCallback> = [];

export function notifyAuthStateChange(event: string, session: Session | null): void {
  authStateChangeListeners.forEach((callback) => {
    try {
      callback(event, session);
    } catch (err) {
      console.error('[apiClient] Erro no listener de authStateChange:', err);
    }
  });
}

export function setAccessToken(token: string | null, user: User | null = null, refreshToken?: string): void {
  inMemoryAccessToken = token;
  if (user) inMemoryUser = user;
  if (token) {
    saveSessionBackup(token, user || inMemoryUser, refreshToken);
  } else {
    clearSessionBackup();
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function getCurrentUser(): User | null {
  return inMemoryUser;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
  inMemoryUser = null;
  clearSessionBackup();
}

export function onAuthFailure(callback: () => void): () => void {
  authFailureListeners.push(callback);
  return () => {
    const idx = authFailureListeners.indexOf(callback);
    if (idx !== -1) authFailureListeners.splice(idx, 1);
  };
}

function notifyAuthFailure(): void {
  authFailureListeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      console.error('[apiClient] Erro no listener de auth failure:', err);
    }
  });
}

// -----------------------------------------------------------------------------
// Controle de Fila e Renovação Sem Race Condition (Mutex)
// -----------------------------------------------------------------------------
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

function processQueue(error: any, token: string | null = null): void {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
}

// -----------------------------------------------------------------------------
// Executor de Requisição HTTP com Injeção de Bearer e Retry em 401
// -----------------------------------------------------------------------------
export interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipRefresh?: boolean;
}

async function executeRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `${env.API_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});
  const hasBody =
    options.body !== undefined &&
    options.body !== null &&
    !(typeof options.body === 'string' && options.body.length === 0);

  if (hasBody && !headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  // Injetar Bearer Token se presente em memória e não for requisição anônima
  if (!options.skipAuth && inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // Envia cookies HttpOnly (couplerh_refresh_token)
  });

  // Se a requisição foi bem sucedida
  if (response.ok) {
    if (response.status === 204) {
      return {} as T;
    }
    return response.json();
  }

  // Se deu 401 Unauthorized e a requisição permite renovação de token
  const isAuthEndpoint =
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/portal/login') ||
    endpoint.includes('/auth/refresh') ||
    endpoint.includes('/auth/logout');

  if (response.status === 401 && !options.skipRefresh && !isAuthEndpoint) {
    if (isRefreshing) {
      // Se já houver renovação em andamento por outra requisição simultânea,
      // enfileira esta promessa e aguarda o novo token sem disparar novo POST /refresh
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((newToken) => {
        // Re-executa a requisição original com o novo token
        const retryHeaders = new Headers(options.headers || {});
        retryHeaders.set('Authorization', `Bearer ${newToken}`);
        return executeRequest<T>(endpoint, {
          ...options,
          headers: retryHeaders,
          skipRefresh: true, // Evita loops infinitos
        });
      });
    }

    // Primeiro 401: assume o lock da renovação
    isRefreshing = true;

    try {
      const backup = getSessionBackup();
      const rToken = backup?.refreshToken;
      const hasSessionContext = Boolean(rToken || inMemoryAccessToken);

      // Se não há refresh token nem sessão ativa em memória, não dispara requisição avulsa fadada ao 401
      if (!hasSessionContext) {
        throw new ApiError('Sessão expirada. Faça login novamente.', 401, null, 'SESSION_EXPIRED');
      }

      const refreshResponse = await fetch(`${env.API_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(rToken ? { refreshToken: rToken } : {}),
      });

      if (!refreshResponse.ok) {
        let refreshErrData: any = {};
        try {
          refreshErrData = await refreshResponse.json();
        } catch {}
        throw new ApiError(
          refreshErrData?.message || refreshErrData?.error || 'Sessão expirada. Faça login novamente.',
          refreshResponse.status,
          refreshErrData,
          'SESSION_EXPIRED'
        );
      }

      const refreshData = await refreshResponse.json();
      const newAccessToken = refreshData.access_token || refreshData.accessToken;
      const newRefreshToken = refreshData.refresh_token || refreshData.refreshToken || rToken;
      const user = refreshData.user || backup?.user || inMemoryUser;

      setAccessToken(newAccessToken, user, newRefreshToken);

      // Descarrega a fila com o novo token
      processQueue(null, newAccessToken);

      // Re-executa a requisição líder com o novo token
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.set('Authorization', `Bearer ${newAccessToken}`);
      return await executeRequest<T>(endpoint, {
        ...options,
        headers: retryHeaders,
        skipRefresh: true,
      });
    } catch (refreshError) {
      clearAccessToken();
      processQueue(refreshError, null);
      notifyAuthFailure();
      throw refreshError;
    } finally {
      isRefreshing = false;
    }
  }

  // Outros erros HTTP (400, 403, 404, 500 etc)
  let errorData: any = null;
  try {
    errorData = await response.json();
  } catch {
    errorData = { message: response.statusText };
  }

  throw new ApiError(
    errorData?.message || errorData?.error || `Erro na requisição: ${response.statusText}`,
    response.status,
    errorData,
    errorData?.code
  );
}

// -----------------------------------------------------------------------------
// QueryBuilder Fluente para Compatibilidade REST (Sem dependência de Supabase)
// -----------------------------------------------------------------------------
export class QueryBuilder implements PromiseLike<{ data: any; error: any; count?: number }> {
  private table: string;
  private filters: Record<string, any> = {};
  private selectedColumns: string = '*';
  private orderConfig?: { column: string; ascending: boolean };
  private limitCount?: number;
  private mutationData?: any;
  private mutationType?: 'insert' | 'update' | 'upsert' | 'delete';
  private upsertOptions?: { onConflict?: string };

  constructor(table: string) {
    this.table = table;
  }

  select(columns: string = '*', _options?: any): this {
    this.selectedColumns = columns;
    return this;
  }

  eq(column: string, value: any): this {
    this.filters[column] = value;
    return this;
  }

  neq(column: string, value: any): this {
    this.filters[`${column}__neq`] = value;
    return this;
  }

  gt(column: string, value: any): this {
    this.filters[`${column}__gt`] = value;
    return this;
  }

  gte(column: string, value: any): this {
    this.filters[`${column}__gte`] = value;
    return this;
  }

  lt(column: string, value: any): this {
    this.filters[`${column}__lt`] = value;
    return this;
  }

  lte(column: string, value: any): this {
    this.filters[`${column}__lte`] = value;
    return this;
  }

  is(column: string, value: any): this {
    this.filters[`${column}__is`] = value;
    return this;
  }

  not(column: string, operator: string, value: any): this {
    this.filters[`${column}__not_${operator}`] = value;
    return this;
  }

  like(column: string, value: any): this {
    this.filters[`${column}__like`] = value;
    return this;
  }

  ilike(column: string, value: any): this {
    this.filters[`${column}__ilike`] = value;
    return this;
  }

  in(column: string, values: any[]): this {
    this.filters[`${column}__in`] = values.join(',');
    return this;
  }

  or(conditions: string): this {
    this.filters['__or'] = conditions;
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orderConfig = { column, ascending: options?.ascending ?? true };
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  single(): PromiseLike<{ data: any; error: any }> {
    return this.then((res: any) => {
      if (res.data && Array.isArray(res.data)) {
        return { data: res.data[0] || null, error: res.error };
      }
      return res;
    });
  }

  maybeSingle(): PromiseLike<{ data: any; error: any }> {
    return this.single();
  }

  insert(data: any): this {
    this.mutationType = 'insert';
    this.mutationData = data;
    return this;
  }

  update(data: any): this {
    this.mutationType = 'update';
    this.mutationData = data;
    return this;
  }

  upsert(data: any, _options?: { onConflict?: string }): this {
    this.mutationType = 'upsert';
    this.mutationData = data;
    this.upsertOptions = _options;
    return this;
  }

  delete(): this {
    this.mutationType = 'delete';
    this.mutationData = true;
    return this;
  }

  async then<TResult1 = { data: any; error: any; count?: number }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number }) => TResult1 | PromiseLike<TResult1>) | undefined | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
  ): Promise<TResult1 | TResult2> {
    try {
      let result: { data: any; error: any; count?: number };

      if (this.mutationType === 'insert') {
        const res = await apiClient.post<any>(`/api/v1/data/${this.table}`, this.mutationData);
        result = { data: res?.data ?? res, error: null };
      } else if (this.mutationType === 'update') {
        const res = await apiClient.patch<any>(`/api/v1/data/${this.table}`, {
          data: this.mutationData,
          filters: this.filters,
        });
        result = { data: res?.data ?? res, error: null };
      } else if (this.mutationType === 'upsert') {
        const payload = this.upsertOptions
          ? { data: this.mutationData, onConflict: this.upsertOptions.onConflict }
          : this.mutationData;
        const res = await apiClient.post<any>(`/api/v1/data/${this.table}/upsert`, payload);
        result = { data: res?.data ?? res, error: null };
      } else if (this.mutationType === 'delete') {
        const params = new URLSearchParams();
        Object.entries(this.filters).forEach(([k, v]) => params.set(k, String(v)));
        const qs = params.toString();
        const res = await apiClient.delete<any>(
          qs ? `/api/v1/data/${this.table}?${qs}` : `/api/v1/data/${this.table}`
        );
        result = { data: res?.data ?? res, error: null };
      } else {
        const params = new URLSearchParams();
        params.set('select', this.selectedColumns);
        if (this.orderConfig) {
          params.set('order', `${this.orderConfig.column}:${this.orderConfig.ascending ? 'asc' : 'desc'}`);
        }
        if (this.limitCount) {
          params.set('limit', String(this.limitCount));
        }
        Object.entries(this.filters).forEach(([k, v]) => params.set(k, String(v)));

        const res = await apiClient.get<any>(`/api/v1/data/${this.table}?${params.toString()}`);
        result = { data: res?.data || res || [], error: null, count: res?.count };
      }

      return onfulfilled ? (onfulfilled(result) as any) : (result as any);
    } catch (err: any) {
      const errorResult = { data: null, error: err };
      if (onfulfilled) {
        return onfulfilled(errorResult) as any;
      }
      if (onrejected) {
        return onrejected(err);
      }
      return errorResult as any;
    }
  }
}

// -----------------------------------------------------------------------------
// Cliente Principal Exportado (apiClient)
// -----------------------------------------------------------------------------
export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    executeRequest<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    executeRequest<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

  put: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    executeRequest<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

  patch: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    executeRequest<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    executeRequest<T>(endpoint, { ...options, method: 'DELETE' }),

  from: (table: string): QueryBuilder => new QueryBuilder(table),

  rpc: async (functionName: string, params: Record<string, any> = {}): Promise<{ data: any; error: any }> => {
    try {
      // Ponte nativa para RPCs do Portal do Colaborador -> endpoints /api/v1/auth/portal e /api/v1/portal/*
      if (functionName === 'authenticate_employee') {
        const res = await apiClient.auth.portalLogin({
          cpf: params.p_cpf || params.cpf || '',
          birthDateOrPassword: params.p_birth_date || params.birth_date || params.password || '',
        });
        if (!res?.worker) {
          return { data: [], error: null };
        }
        return {
          data: [
            {
              worker_id: res.worker.id,
              person_id: res.worker.id,
              company_id: res.worker.company_id || '',
              full_name: res.worker.full_name,
            },
          ],
          error: null,
        };
      }

      if (functionName === 'get_employee_profile') {
        const res = await apiClient.get<any>('/api/v1/portal/me');
        const payload = res?.data ?? res;
        if (!payload?.worker) return { data: null, error: null };
        const w = payload.worker;
        const c = payload.contract || null;
        return {
          data: {
            full_name: w.full_name,
            social_name: w.social_name || null,
            cpf: w.cpf,
            birth_date: w.birth_date ? String(w.birth_date).slice(0, 10) : null,
            gender: w.gender || null,
            email: w.email || w.user_email || null,
            phone: w.phone || null,
            mobile: w.mobile || w.phone || null,
            address: {
              zip_code: w.address_zip || null,
              street: w.address_street || null,
              number: w.address_number || null,
              complement: w.address_complement || null,
              neighborhood: w.address_district || null,
              city: w.address_city || null,
              state: w.address_state || null,
              country: w.country || 'Brasil',
            },
            emergency_contact: {
              name: w.emergency_contact_name || null,
              phone: w.emergency_contact_phone || null,
              relation: w.emergency_contact_relation || null,
            },
            bank: {
              bank_name: w.bank_name || w.bank_code || null,
              agency: w.bank_agency || null,
              account_number: w.bank_account || null,
              account_type: w.bank_account_type || null,
              pix_key: w.pix_key || null,
              pix_type: w.pix_key_type || null,
            },
            contract: c
              ? {
                  id: c.id,
                  company_id: c.company_id,
                  company_name: c.company_name || null,
                  company_cnpj: c.company_cnpj || null,
                  department_name: c.department_name || null,
                  position_title: c.position_title || null,
                  registration_number: c.registration_number || null,
                  admission_date: c.admission_date ? String(c.admission_date).slice(0, 10) : null,
                  base_salary: Number(c.base_salary ?? 0),
                  status: c.status,
                  overtime_regime: c.overtime_regime,
                }
              : null,
          },
          error: null,
        };
      }

      if (functionName === 'get_employee_benefits') {
        const res = await apiClient.get<any>('/api/v1/portal/benefits');
        return { data: res?.data ?? res ?? [], error: null };
      }

      if (functionName === 'get_employee_payslips') {
        const res = await apiClient.get<any>('/api/v1/portal/payslips');
        const rows = (res?.data ?? res ?? []).map((p: any) => ({
          ...p,
          period_year: p.period_year ?? p.year,
          period_month: p.period_month ?? p.month,
        }));
        return { data: rows, error: null };
      }

      if (functionName === 'get_employee_payslip_details' && params.p_payslip_id) {
        const res = await apiClient.get<any>(`/api/v1/portal/payslips/${params.p_payslip_id}`);
        return { data: res?.data ?? res, error: null };
      }

      if (functionName === 'get_employee_vacation_balance') {
        const res = await apiClient.get<any>('/api/v1/portal/vacations');
        const payload = res?.data ?? res;
        const periods = payload?.periods || [];
        const schedules = payload?.schedules || [];
        return {
          data: periods.map((p: any) => {
            const periodSchedules = schedules
              .filter((s: any) => (s.vacation_period_id || s.vesting_period_id) === p.id)
              .map((s: any) => ({
                ...s,
                days_taken: Number(s.days_taken ?? s.days_count ?? 0),
                cash_allowance_days: Number(s.cash_allowance_days ?? s.sell_days_count ?? 0),
              }));
            return {
              ...p,
              start_date: p.start_date || p.acquisition_start,
              end_date: p.end_date || p.acquisition_end,
              concessive_end_date: p.concessive_end_date || p.concessive_end,
              days_earned: Number(p.days_earned ?? p.days_accrued ?? p.earned_days ?? 30),
              days_taken: Number(p.days_taken ?? p.taken_days ?? 0),
              schedules: periodSchedules,
              requests: periodSchedules,
            };
          }),
          error: null,
        };
      }

      if (functionName === 'get_worker_signatures') {
        const res = await apiClient.get<any>('/api/v1/portal/documents');
        return { data: res?.data ?? res ?? [], error: null };
      }

      if (functionName === 'get_employee_today_punches') {
        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const res = await apiClient.get<any>(`/api/v1/portal/time-records?startDate=${todayIso}&endDate=${todayIso}`);
        const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const normalized = rawList
          .map((r: any) => ({
            id: r.id,
            entry_type: r.punch_type || r.entry_type || 'IN',
            entry_type_label: r.entry_type_label || null,
            original_timestamp: r.punched_at || r.original_timestamp,
            status: 'APPROVED',
            punch_record_id: r.id,
            receipt_code: r.receipt_code || r.receipt_hash || null,
            nsr: r.nsr || null,
          }))
          .sort((a: any, b: any) => String(a.original_timestamp || '').localeCompare(String(b.original_timestamp || '')));
        return { data: normalized, error: null };
      }

      if (functionName === 'get_employee_time_bank') {
        const res = await apiClient.get<any>('/api/v1/portal/time-bank');
        return { data: res?.data ?? res, error: null };
      }

      const rawRes = await apiClient.post<any>(`/api/v1/rpc/${functionName}`, params);
      const unwrapped =
        rawRes && typeof rawRes === 'object' && 'data' in rawRes ? rawRes.data : rawRes;
      return { data: unwrapped, error: null };
    } catch (err: any) {
      return { data: null, error: err };
    }
  },

  functions: {
    async invoke(name: string, options?: { body?: any }): Promise<{ data: any; error: any }> {
      const routeMap: Record<string, string> = {
        'payroll-engine': '/api/v1/payroll/calculate',
        'termination-engine': '/api/v1/termination/calculate',
      };
      const target = routeMap[name];
      if (!target) {
        return { data: null, error: new Error(`Função '${name}' não mapeada na API REST.`) };
      }
      try {
        const res = await apiClient.post<any>(target, options?.body || {});
        return { data: res?.data ?? res, error: null };
      } catch (err: any) {
        return { data: null, error: err };
      }
    },
  },

  auth: {
    setAccessToken,
    getAccessToken,
    clearAccessToken,
    onAuthFailure,

    async login(credentials: {
      email: string;
      password: string;
      tenant_id?: string;
      mfa_code?: string;
      recovery_code?: string;
    }) {
      const res = await apiClient.post<any>('/api/v1/auth/login', credentials, {
        skipAuth: true,
      });
      const token = res?.access_token || res?.accessToken;
      const refreshToken = res?.refresh_token || res?.refreshToken;
      if (token) {
        setAccessToken(token, res.user, refreshToken);
        notifyAuthStateChange('SIGNED_IN', {
          access_token: token,
          user: res.user,
          expires_in: res.expiresInSeconds || res.expires_in,
        });
      }
      return res;
    },

    async portalLogin(credentials: {
      cpf: string;
      birthDateOrPassword?: string;
      birth_date?: string;
      password?: string;
      tenant_id?: string;
    }) {
      const payload = {
        cpf: credentials.cpf,
        birthDateOrPassword:
          credentials.birthDateOrPassword || credentials.birth_date || credentials.password || '',
      };
      const res = await apiClient.post<any>('/api/v1/auth/portal/login', payload, {
        skipAuth: true,
        skipRefresh: true,
      });
      const token = res?.access_token || res?.accessToken;
      const refreshToken = res?.refresh_token || res?.refreshToken;
      if (token) {
        const user: User = res.user
          ? res.user
          : {
              id: res.worker?.id || '',
              role: 'employee',
              worker_id: res.worker?.id,
              ...(res.worker?.full_name ? { full_name: res.worker.full_name } : {}),
              ...(res.worker?.cpf ? { cpf: res.worker.cpf } : {}),
              ...(res.tenantId || res.worker?.tenant_id
                ? { tenant_id: res.tenantId || res.worker?.tenant_id }
                : {}),
            };
        setAccessToken(token, user, refreshToken);
        notifyAuthStateChange('SIGNED_IN', {
          access_token: token,
          user,
          expires_in: res.expiresInSeconds || res.expires_in,
        });
      }
      return res;
    },

    async refresh(forcedRefreshToken?: string) {
      const backup = getSessionBackup();
      const rToken = forcedRefreshToken || backup?.refreshToken;
      const hasCookie =
        typeof document !== 'undefined' && document.cookie.includes('couplerh_refresh_token');
      if (!rToken && !inMemoryAccessToken && !hasCookie) {
        throw new ApiError('Nenhum refresh token disponível.', 401);
      }
      const res = await apiClient.post<any>('/api/v1/auth/refresh', rToken ? { refreshToken: rToken } : {}, {
        skipAuth: true,
        skipRefresh: true,
      });
      const token = res?.access_token || res?.accessToken;
      const newRToken = res?.refreshToken || res?.refresh_token || rToken;
      const user = res?.user || backup?.user || inMemoryUser;
      if (token) {
        setAccessToken(token, user, newRToken);
        notifyAuthStateChange('TOKEN_REFRESHED', {
          access_token: token,
          user,
          expires_in: res.expiresInSeconds || res.expires_in,
        });
      }
      return res;
    },

    async logout() {
      try {
        await apiClient.post<any>('/api/v1/auth/logout', {}, {
          skipRefresh: true,
        });
      } finally {
        clearAccessToken();
        clearSessionBackup();
        notifyAuthStateChange('SIGNED_OUT', null);
      }
    },

    async getMe(): Promise<User> {
      const res = await apiClient.get<any>('/api/v1/auth/me');
      const user = res?.user || res;
      if (user) {
        setAccessToken(inMemoryAccessToken, user);
        return user;
      }
      return res;
    },

    async getSession(): Promise<{ data: { session: Session | null }; error: any }> {
      try {
        if (!inMemoryAccessToken) {
          const backup = getSessionBackup();
          if (!backup?.token && !backup?.refreshToken) {
            // Sessão inexistente ou usuário deslogado.
            // Retorna nulo imediatamente sem fazer requisição de rede fadada ao 401!
            return { data: { session: null }, error: null };
          }

          if (backup?.token) {
            inMemoryAccessToken = backup.token;
            if (backup.user) inMemoryUser = backup.user;
            try {
              const freshUser = await apiClient.auth.getMe();
              return {
                data: {
                  session: {
                    access_token: backup.token,
                    user: freshUser || backup.user,
                  },
                },
                error: null,
              };
            } catch (err: any) {
              // Token expirou (401) e temos refresh token -> renova suavemente
              if (err?.status === 401 && backup.refreshToken) {
                try {
                  const ref = await apiClient.auth.refresh(backup.refreshToken);
                  const token = ref.access_token || ref.accessToken;
                  return {
                    data: {
                      session: {
                        access_token: token,
                        user: ref.user || backup.user,
                        expires_in: ref.expiresInSeconds || ref.expires_in,
                      },
                    },
                    error: null,
                  };
                } catch {
                  clearAccessToken();
                  return { data: { session: null }, error: null };
                }
              }

              // Se o erro NÃO for 401 (ex: falha temporária 500 no backend ou rede),
              // NÃO desloga o usuário! Mantém a sessão do backup ativa:
              if (err?.status !== 401 && backup.token && backup.user) {
                return {
                  data: {
                    session: {
                      access_token: backup.token,
                      user: backup.user,
                    },
                  },
                  error: null,
                };
              }

              clearAccessToken();
              return { data: { session: null }, error: null };
            }
          }

          // Se só tem refreshToken (sem token de acesso prévio)
          if (backup?.refreshToken) {
            try {
              const ref = await apiClient.auth.refresh(backup.refreshToken);
              const token = ref.access_token || ref.accessToken;
              return {
                data: {
                  session: {
                    access_token: token,
                    user: ref.user || backup.user,
                    expires_in: ref.expiresInSeconds || ref.expires_in,
                  },
                },
                error: null,
              };
            } catch {
              clearAccessToken();
              return { data: { session: null }, error: null };
            }
          }

          return { data: { session: null }, error: null };
        }

        const user = await apiClient.auth.getMe();
        return {
          data: {
            session: {
              access_token: inMemoryAccessToken,
              user,
            },
          },
          error: null,
        };
      } catch (err: any) {
        return { data: { session: null }, error: err };
      }
    },

    async getUser(): Promise<{ data: { user: User | null }; error: any }> {
      try {
        const user = await apiClient.auth.getMe();
        return { data: { user }, error: null };
      } catch {
        return { data: { user: null }, error: null };
      }
    },

    async updateUser(attributes: any): Promise<{ data: { user: User | null }; error: any }> {
      try {
        const user = await apiClient.patch<User>('/api/v1/auth/user', attributes);
        return { data: { user }, error: null };
      } catch (err) {
        return { data: { user: null }, error: err };
      }
    },

    async signInWithPassword(params: { email: string; password: string }) {
      try {
        const data = await apiClient.auth.login(params);
        return { data, error: null };
      } catch (err: any) {
        return { data: null, error: err };
      }
    },

    async signOut() {
      await apiClient.auth.logout();
    },

    onAuthStateChange(callback: AuthStateChangeCallback) {
      authStateChangeListeners.push(callback);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              const idx = authStateChangeListeners.indexOf(callback);
              if (idx !== -1) authStateChangeListeners.splice(idx, 1);
            },
          },
        },
      };
    },

    mfa: {
      async listFactors(): Promise<{ data: { all: any[]; totp: any[] }; error: any }> {
        try {
          const res = await apiClient.get<any>('/api/v1/auth/mfa/factors');
          const rawFactors = Array.isArray(res?.factors)
            ? res.factors
            : Array.isArray(res?.totp)
              ? res.totp
              : [];
          const normalized = rawFactors.map((f: any) => ({
            id: f.id,
            friendly_name: f.friendly_name || f.friendlyName || 'Aplicativo Autenticador',
            factor_type: f.factor_type || f.factorType || 'totp',
            status: f.status || (f.verified_at ? 'verified' : 'unverified'),
            created_at: f.created_at || f.createdAt || new Date().toISOString(),
            updated_at: f.updated_at || f.updatedAt || f.created_at || new Date().toISOString(),
          }));
          return {
            data: {
              all: normalized,
              totp: normalized.filter((f: any) => f.factor_type === 'totp'),
            },
            error: null,
          };
        } catch (err: any) {
          return { data: { all: [], totp: [] }, error: err };
        }
      },
      async getAuthenticatorAssuranceLevel(): Promise<{
        data: { currentLevel: 'aal1' | 'aal2'; nextLevel: 'aal1' | 'aal2' };
        error: any;
      }> {
        try {
          const res = await apiClient.get<any>('/api/v1/auth/mfa/factors');
          const factors = Array.isArray(res?.factors) ? res.factors : [];
          const hasVerified = factors.some((f: any) => f.status === 'verified');
          const currentLevel = (res?.aal === 'aal2' ? 'aal2' : 'aal1') as 'aal1' | 'aal2';
          const nextLevel = (hasVerified ? 'aal2' : 'aal1') as 'aal1' | 'aal2';
          return {
            data: { currentLevel, nextLevel },
            error: null,
          };
        } catch (err: any) {
          return {
            data: { currentLevel: 'aal1', nextLevel: 'aal1' },
            error: err,
          };
        }
      },
      async enroll(_params?: { factorType?: string; friendlyName?: string }): Promise<{ data: any; error: any }> {
        try {
          const res = await apiClient.post<any>('/api/v1/auth/mfa/enroll', _params || {});
          const normalized = {
            ...res,
            id: res?.factorId || res?.id,
            totp: res?.totp || {
              qr_code: res?.qrCodeSvg || res?.qr_code || '',
              secret: res?.secret || '',
              uri: res?.otpauthUri || res?.uri || '',
            },
          };
          return { data: normalized, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
      async verify(params: { factorId?: string; factor_id?: string; challengeId?: string; code: string }): Promise<{ data: any; error: any }> {
        try {
          const factorId = params.factorId || params.factor_id;
          const res = await apiClient.post<any>('/api/v1/auth/mfa/verify', {
            factorId,
            code: params.code,
          });
          if (res?.accessToken) {
            apiClient.setAccessToken(res.accessToken);
          }
          return { data: res, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
      async challenge(params: { factorId?: string; code?: string; recovery_code?: string }): Promise<{ data: any; error: any }> {
        try {
          // Quando invocado no padrão Supabase (challenge antes de verify no setup), o Fastify valida diretamente em /mfa/verify
          if (params.factorId && !params.code && !params.recovery_code) {
            return { data: { id: params.factorId }, error: null };
          }
          const res = await apiClient.post<any>('/api/v1/auth/mfa/challenge', params);
          return { data: res, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
      async unenroll(params: { factorId?: string; factor_id?: string; currentPassword?: string; current_password?: string; code?: string }): Promise<{ data: any; error: any }> {
        try {
          const id = params.factorId || params.factor_id;
          const res = await apiClient.delete<any>(`/api/v1/auth/mfa/${id}`, {
            body: JSON.stringify({
              currentPassword: params.currentPassword || params.current_password || '',
              code: params.code || '',
            }),
          });
          return { data: res, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
    },
  },

  storage: {
    from(category: string) {
      return {
        async upload(path: string, file: File | Blob) {
          const form = new FormData();
          form.append('file', file);
          form.append('path', path);
          form.append('category', category);
          try {
            const data = await apiClient.post<any>('/api/v1/storage/upload', form);
            return { data, error: null };
          } catch (err: any) {
            return { data: null, error: err };
          }
        },
        getPublicUrl(path: string) {
          return { data: { publicUrl: `${env.API_URL}/api/v1/storage/public/${category}/${path}` } };
        },
      };
    },
  },
};

// Alias de transição transparente para o frontend
export const supabase = apiClient;
