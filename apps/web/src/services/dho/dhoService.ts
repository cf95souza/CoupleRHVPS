import { apiClient } from '../../lib/apiClient';

export type OrgUnitType =
  | 'COMPANY'
  | 'BOARD'
  | 'DIRECTORATE'
  | 'MANAGEMENT'
  | 'AREA'
  | 'SQUAD'
  | 'TEAM';

export type ApprovalPolicy = 'ANY_LEADER' | 'ALL_LEADERS';
export type LeadershipType = 'PRIMARY' | 'CO_LEADER' | 'INTERIM';
export type EvaluationCycleType = '90' | '180' | '360';
export type RelationshipType =
  | 'SELF'
  | 'LEADER_TO_SUBORDINATE'
  | 'SUBORDINATE_TO_LEADER'
  | 'PEER';
export type QuestionPillar =
  | 'PERFORMANCE'
  | 'POTENTIAL'
  | 'CULTURE'
  | 'LEADERSHIP'
  | 'TECHNICAL';
export type QuestionAnswerType = 'SCALE_1_5' | 'SCALE_1_10' | 'OPEN_TEXT' | 'YES_NO';
export type QuestionTargetAudience = 'ALL' | 'LEADERS_ONLY' | 'NON_LEADERS';

export interface OrgUnitLeader {
  id: string;
  org_unit_id: string;
  worker_id: string;
  leadership_type: LeadershipType;
  can_approve_vacations: boolean;
  can_approve_time_adjustments: boolean;
  can_view_time_bank: boolean;
  valid_from: string;
  valid_until: string | null;
  worker_name?: string;
  position_title?: string | null;
  department_name?: string | null;
  company_name?: string | null;
}

export interface OrgUnitMember {
  id: string;
  org_unit_id: string;
  worker_id: string;
  contract_id: string | null;
  is_primary_unit: boolean;
  role_label: string | null;
  joined_at: string;
  worker_name?: string;
  position_title?: string | null;
  department_name?: string | null;
  registration_number?: string | null;
}

export interface OrgUnitFlat {
  id: string;
  tenant_id: string;
  company_id: string | null;
  parent_unit_id: string | null;
  department_id: string | null;
  cost_center_id: string | null;
  name: string;
  code: string | null;
  description: string | null;
  unit_type: OrgUnitType;
  approval_policy: ApprovalPolicy;
  color_hex: string;
  sort_order: number;
  is_active: boolean;
}

export interface OrgTreeNode extends OrgUnitFlat {
  leaders: OrgUnitLeader[];
  active_leaders_count: number;
  has_shared_leadership: boolean;
  members: OrgUnitMember[];
  direct_member_count: number;
  total_headcount: number;
  children: OrgTreeNode[];
}

export interface OrgChartTreeResponse {
  tree: OrgTreeNode[];
  flat_units: OrgUnitFlat[];
  summary: {
    total_units: number;
    total_allocated_workers: number;
    shared_leadership_units: number;
    total_leader_assignments: number;
  };
}

export interface AvailableOrgWorker {
  worker_id: string;
  full_name: string;
  email: string | null;
  contract_id: string | null;
  company_id: string | null;
  registration_number: string | null;
  position_title: string | null;
  department_name: string | null;
  company_name: string | null;
  is_leader: boolean;
  unit_memberships_count: number;
}

export interface DhoQuestion {
  id: string;
  pillar: QuestionPillar;
  category: string;
  question_text: string;
  helper_text: string | null;
  answer_type: QuestionAnswerType;
  target_audience: QuestionTargetAudience;
  weight: number;
  is_required: boolean;
  is_active: boolean;
  is_system_template: boolean;
}

export interface DhoCycle {
  id: string;
  company_id: string | null;
  company_name?: string | null;
  title: string;
  description: string | null;
  cycle_type: EvaluationCycleType;
  start_date: string;
  end_date: string;
  weight_self: number;
  weight_leader: number;
  weight_subordinate: number;
  weight_peer: number;
  min_responses_anonymity: number;
  allow_peer_evaluation: boolean;
  status: 'DRAFT' | 'OPEN' | 'CALIBRATION' | 'CLOSED' | 'ARCHIVED';
  questions_count?: number;
  total_assignments?: number;
  submitted_assignments?: number;
  adherence_rate?: number;
  questions?: any[];
}

export const UNIT_TYPE_LABELS: Record<OrgUnitType, string> = {
  COMPANY: 'Empresa',
  BOARD: 'Conselho / Presidência',
  DIRECTORATE: 'Diretoria',
  MANAGEMENT: 'Gerência',
  AREA: 'Área / Departamento',
  SQUAD: 'Squad / Projeto',
  TEAM: 'Time / Equipe',
};

export const LEADERSHIP_TYPE_LABELS: Record<LeadershipType, string> = {
  PRIMARY: 'Líder Titular',
  CO_LEADER: 'Co-Líder',
  INTERIM: 'Líder Interino',
};

export const APPROVAL_POLICY_LABELS: Record<ApprovalPolicy, string> = {
  ANY_LEADER: 'Qualquer líder aprova',
  ALL_LEADERS: 'Aprovação conjunta de todos',
};

export const PILLAR_LABELS: Record<QuestionPillar, string> = {
  PERFORMANCE: 'Desempenho & Entrega',
  POTENTIAL: 'Potencial & Evolução',
  CULTURE: 'Cultura & Colaboração',
  LEADERSHIP: 'Liderança',
  TECHNICAL: 'Domínio Técnico',
};

export const ANSWER_TYPE_LABELS: Record<QuestionAnswerType, string> = {
  SCALE_1_5: 'Escala 1 a 5 (Estrelas)',
  SCALE_1_10: 'Escala 1 a 10',
  OPEN_TEXT: 'Texto Aberto (Qualitativo)',
  YES_NO: 'Sim / Não',
};

export const TARGET_AUDIENCE_LABELS: Record<QuestionTargetAudience, string> = {
  ALL: 'Todos os Colaboradores',
  LEADERS_ONLY: 'Somente Líderes',
  NON_LEADERS: 'Não-Líderes',
};

export const RELATIONSHIP_LABELS: Record<RelationshipType | 'ALL', string> = {
  ALL: 'Todas as Relações',
  SELF: 'Autoavaliação',
  LEADER_TO_SUBORDINATE: 'Líder → Liderado',
  SUBORDINATE_TO_LEADER: 'Liderado → Líder',
  PEER: 'Avaliação de Pares',
};

export const CYCLE_STATUS_LABELS: Record<DhoCycle['status'], string> = {
  DRAFT: 'Rascunho',
  OPEN: 'Em Andamento (Aberto)',
  CALIBRATION: 'Em Calibração',
  CLOSED: 'Encerrado',
  ARCHIVED: 'Arquivado',
};

function unwrap<T>(res: any): T {
  if (res && typeof res === 'object' && 'data' in res) {
    return res.data as T;
  }
  return res as T;
}

export const dhoService = {
  // ── Organograma Vivo ──
  async getOrgChartTree(params?: { company_id?: string | null; include_inactive?: boolean }): Promise<OrgChartTreeResponse> {
    const qs = new URLSearchParams();
    if (params?.company_id && params.company_id !== 'ALL') qs.set('company_id', params.company_id);
    if (params?.include_inactive) qs.set('include_inactive', 'true');
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: OrgChartTreeResponse }>(`/api/v1/dho/org-chart/tree${queryStr}`);
    return unwrap<OrgChartTreeResponse>(res);
  },

  async getAvailableWorkers(params?: { company_id?: string | null; search?: string }): Promise<AvailableOrgWorker[]> {
    const qs = new URLSearchParams();
    if (params?.company_id && params.company_id !== 'ALL') qs.set('company_id', params.company_id);
    if (params?.search) qs.set('search', params.search);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: AvailableOrgWorker[] }>(`/api/v1/dho/org-chart/available-workers${queryStr}`);
    return unwrap<AvailableOrgWorker[]>(res);
  },

  async createOrgUnit(payload: {
    company_id?: string | null;
    parent_unit_id?: string | null;
    name: string;
    code?: string | null;
    description?: string | null;
    unit_type: OrgUnitType;
    approval_policy: ApprovalPolicy;
    color_hex: string;
    sort_order?: number;
  }): Promise<OrgUnitFlat> {
    const res = await apiClient.post<{ success: boolean; data: OrgUnitFlat }>('/api/v1/dho/org-units', payload);
    return unwrap<OrgUnitFlat>(res);
  },

  async updateOrgUnit(id: string, payload: Partial<OrgUnitFlat>): Promise<OrgUnitFlat> {
    const res = await apiClient.patch<{ success: boolean; data: OrgUnitFlat }>(`/api/v1/dho/org-units/${id}`, payload);
    return unwrap<OrgUnitFlat>(res);
  },

  async deleteOrgUnit(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/org-units/${id}`);
  },

  async addUnitLeader(
    unitId: string,
    payload: {
      worker_id: string;
      leadership_type: LeadershipType;
      can_approve_vacations: boolean;
      can_approve_time_adjustments: boolean;
      can_view_time_bank: boolean;
      valid_from?: string;
      valid_until?: string | null;
    }
  ): Promise<OrgUnitLeader> {
    const res = await apiClient.post<{ success: boolean; data: OrgUnitLeader }>(
      `/api/v1/dho/org-units/${unitId}/leaders`,
      payload
    );
    return unwrap<OrgUnitLeader>(res);
  },

  async updateUnitLeader(
    unitId: string,
    leaderId: string,
    payload: Partial<Omit<OrgUnitLeader, 'id' | 'org_unit_id' | 'worker_id'>>
  ): Promise<OrgUnitLeader> {
    const res = await apiClient.patch<{ success: boolean; data: OrgUnitLeader }>(
      `/api/v1/dho/org-units/${unitId}/leaders/${leaderId}`,
      payload
    );
    return unwrap<OrgUnitLeader>(res);
  },

  async removeUnitLeader(unitId: string, leaderId: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/org-units/${unitId}/leaders/${leaderId}`);
  },

  async addUnitMember(
    unitId: string,
    payload: {
      worker_id: string;
      is_primary_unit?: boolean;
      role_label?: string | null;
      joined_at?: string;
    }
  ): Promise<OrgUnitMember> {
    const res = await apiClient.post<{ success: boolean; data: OrgUnitMember }>(
      `/api/v1/dho/org-units/${unitId}/members`,
      payload
    );
    return unwrap<OrgUnitMember>(res);
  },

  async removeUnitMember(unitId: string, memberId: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/org-units/${unitId}/members/${memberId}`);
  },

  // ── Banco de Perguntas & Ciclos 360º (usados nos itens V12-04 / V12-05 / V12-06) ──
  async listQuestions(params?: { pillar?: string; search?: string }): Promise<DhoQuestion[]> {
    const qs = new URLSearchParams();
    if (params?.pillar) qs.set('pillar', params.pillar);
    if (params?.search) qs.set('search', params.search);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: DhoQuestion[] }>(`/api/v1/dho/questions${queryStr}`);
    return unwrap<DhoQuestion[]>(res);
  },

  async createQuestion(payload: Omit<DhoQuestion, 'id' | 'is_active' | 'is_system_template'>): Promise<DhoQuestion> {
    const res = await apiClient.post<{ success: boolean; data: DhoQuestion }>('/api/v1/dho/questions', payload);
    return unwrap<DhoQuestion>(res);
  },

  async updateQuestion(id: string, payload: Partial<DhoQuestion>): Promise<DhoQuestion> {
    const res = await apiClient.patch<{ success: boolean; data: DhoQuestion }>(`/api/v1/dho/questions/${id}`, payload);
    return unwrap<DhoQuestion>(res);
  },

  async deleteQuestion(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/questions/${id}`);
  },

  async seedDefaultQuestions(): Promise<{ inserted_count: number }> {
    const res = await apiClient.post<{ success: boolean; data: { inserted_count: number } }>('/api/v1/dho/questions/seed-defaults', {});
    return unwrap<{ inserted_count: number }>(res);
  },

  async listCycles(): Promise<DhoCycle[]> {
    const res = await apiClient.get<{ success: boolean; data: DhoCycle[] }>('/api/v1/dho/cycles');
    return unwrap<DhoCycle[]>(res);
  },

  async getCycle(id: string): Promise<DhoCycle> {
    const res = await apiClient.get<{ success: boolean; data: DhoCycle }>(`/api/v1/dho/cycles/${id}`);
    return unwrap<DhoCycle>(res);
  },

  async createCycle(payload: any): Promise<DhoCycle> {
    const res = await apiClient.post<{ success: boolean; data: DhoCycle }>('/api/v1/dho/cycles', payload);
    return unwrap<DhoCycle>(res);
  },

  async updateCycle(id: string, payload: any): Promise<DhoCycle> {
    const res = await apiClient.patch<{ success: boolean; data: DhoCycle }>(`/api/v1/dho/cycles/${id}`, payload);
    return unwrap<DhoCycle>(res);
  },

  async deleteCycle(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/cycles/${id}`);
  },

  async setCycleQuestions(cycleId: string, questions: any[]): Promise<any[]> {
    const res = await apiClient.put<{ success: boolean; data: any[] }>(`/api/v1/dho/cycles/${cycleId}/questions`, { questions });
    return unwrap<any[]>(res);
  },

  async generateCycleMatrix(cycleId: string, payload?: { preview_only?: boolean; replace_existing?: boolean; include_peers?: boolean }): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(`/api/v1/dho/cycles/${cycleId}/generate-matrix`, payload || {});
    return unwrap<any>(res);
  },

  async getCycleAssignments(cycleId: string): Promise<any> {
    const res = await apiClient.get<{ success: boolean; data: any }>(`/api/v1/dho/cycles/${cycleId}/assignments`);
    return unwrap<any>(res);
  },

  async addManualAssignment(
    cycleId: string,
    payload: {
      evaluator_worker_id: string;
      evaluated_worker_id: string;
      relationship_type: RelationshipType;
      org_unit_id?: string | null;
    }
  ): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(
      `/api/v1/dho/cycles/${cycleId}/assignments`,
      payload
    );
    return unwrap<any>(res);
  },

  async removeManualAssignment(cycleId: string, assignmentId: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/cycles/${cycleId}/assignments/${assignmentId}`);
  },

  async updateCycleStatus(cycleId: string, status: DhoCycle['status']): Promise<DhoCycle> {
    const res = await apiClient.post<{ success: boolean; data: DhoCycle }>(`/api/v1/dho/cycles/${cycleId}/status`, { status });
    return unwrap<DhoCycle>(res);
  },

  async getCycleAnalytics(cycleId: string, orgUnitId?: string): Promise<any> {
    const q = orgUnitId ? `?org_unit_id=${encodeURIComponent(orgUnitId)}` : '';
    const res = await apiClient.get<{ success: boolean; data: any }>(`/api/v1/dho/cycles/${cycleId}/analytics${q}`);
    return unwrap<any>(res);
  },

  // ── Avaliador & Portal do Líder ──
  async getMyEvaluations(): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/api/v1/dho/my-evaluations');
    return unwrap<any[]>(res);
  },

  async getAssignmentForm(assignmentId: string): Promise<any> {
    const res = await apiClient.get<{ success: boolean; data: any }>(`/api/v1/dho/assignments/${assignmentId}/form`);
    return unwrap<any>(res);
  },

  async saveAssignmentAnswers(assignmentId: string, answers: any[]): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(`/api/v1/dho/assignments/${assignmentId}/answers`, { answers });
    return unwrap<any>(res);
  },

  async submitAssignment(assignmentId: string, answers?: any[]): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(`/api/v1/dho/assignments/${assignmentId}/submit`, answers ? { answers } : {});
    return unwrap<any>(res);
  },

  async getLeaderScope(): Promise<any> {
    const res = await apiClient.get<{ success: boolean; data: any }>('/api/v1/leader/me/scope');
    return unwrap<any>(res);
  },

  async getLeaderTeamTimeBank(includeIndirect = false): Promise<any> {
    const res = await apiClient.get<{ success: boolean; data: any }>(
      `/api/v1/leader/team/time-bank${includeIndirect ? '?include_indirect=true' : ''}`
    );
    return unwrap<any>(res);
  },

  async getLeaderTeamTimeBankTransactions(workerId: string): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: any[] }>(
      `/api/v1/leader/team/time-bank/${workerId}/transactions`
    );
    return unwrap<any[]>(res);
  },

  async requestPortalVacation(payload: {
    vacationPeriodId: string;
    startDate: string;
    endDate: string;
    daysCount: number;
    sellDaysCount: number;
    wantsThirteenthAdvance: boolean;
    employeeNotes?: string;
  }): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any; message?: string }>(
      '/api/v1/portal/vacations/request',
      payload
    );
    return unwrap<any>(res);
  },

  async getLeaderTeamVacations(): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/api/v1/leader/team/vacations');
    return unwrap<any[]>(res);
  },

  async decideTeamVacation(scheduleId: string, decision: 'APPROVED' | 'REJECTED', notes: string): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(
      `/api/v1/leader/team/vacations/${scheduleId}/decide`,
      { decision, notes }
    );
    return unwrap<any>(res);
  },

  async getLeaderTeamTimeAdjustments(): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/api/v1/leader/team/time-adjustments');
    return unwrap<any[]>(res);
  },

  async decideTeamTimeAdjustment(adjId: string, decision: 'APPROVED' | 'REJECTED', reviewNotes: string): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(
      `/api/v1/leader/team/time-adjustments/${adjId}/decide`,
      { decision, review_notes: reviewNotes }
    );
    return unwrap<any>(res);
  },

  async getLeaderTodayRadar(): Promise<any[]> {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/api/v1/leader/team/today-radar');
    return unwrap<any[]>(res);
  },

  // ── Engajamento V12-07: Clima Anônimo, PDI & Mural de Kudos ──
  async getMyClimatePulseStatus(): Promise<{ week_start_date: string; answered_this_week: boolean }> {
    const res = await apiClient.get<{ success: boolean; data: any }>('/api/v1/dho/engagement/climate/my-status');
    return unwrap(res);
  },

  async submitClimatePulse(mood_score: number, comment?: string): Promise<void> {
    await apiClient.post('/api/v1/dho/engagement/climate/pulse', {
      mood_score,
      comment: comment?.trim() || null,
    });
  },

  async getClimateAnalytics(): Promise<any> {
    const res = await apiClient.get<{ success: boolean; data: any }>('/api/v1/dho/engagement/climate/analytics');
    return unwrap(res);
  },

  async listPdis(params?: { mine_only?: boolean; worker_id?: string }): Promise<any[]> {
    const qs = new URLSearchParams();
    if (params?.mine_only) qs.set('mine_only', 'true');
    if (params?.worker_id) qs.set('worker_id', params.worker_id);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: any[] }>(`/api/v1/dho/engagement/pdi${queryStr}`);
    return unwrap(res);
  },

  async createPdi(payload: any): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>('/api/v1/dho/engagement/pdi', payload);
    return unwrap(res);
  },

  async addPdiAction(planId: string, payload: { title: string; action_type: string; due_date?: string | null }): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>(`/api/v1/dho/engagement/pdi/${planId}/actions`, payload);
    return unwrap(res);
  },

  async togglePdiAction(actionId: string): Promise<any> {
    const res = await apiClient.patch<{ success: boolean; data: any }>(`/api/v1/dho/engagement/pdi/actions/${actionId}/toggle`, {});
    return unwrap(res);
  },

  async deletePdi(planId: string): Promise<void> {
    await apiClient.delete(`/api/v1/dho/engagement/pdi/${planId}`);
  },

  async getKudosFeed(): Promise<{ items: any[]; colleagues: any[]; by_value: Record<string, number> }> {
    const res = await apiClient.get<{ success: boolean; data: any }>('/api/v1/dho/engagement/kudos');
    return unwrap(res);
  },

  async sendKudos(payload: { to_worker_id: string; company_value: string; message: string }): Promise<any> {
    const res = await apiClient.post<{ success: boolean; data: any }>('/api/v1/dho/engagement/kudos', payload);
    return unwrap(res);
  },

  // ── Aniversário do Colaborador (V12-08) ──
  async getBirthdayStatus(): Promise<{
    show_modal: boolean;
    worker_id?: string;
    first_name?: string;
    full_name?: string;
    company_name?: string;
    celebration_year?: number;
  }> {
    const res = await apiClient.get<{ success: boolean; data: any }>('/api/v1/dho/engagement/birthday/status');
    return unwrap(res);
  },

  async dismissBirthdayModal(celebrationYear?: number): Promise<void> {
    await apiClient.post('/api/v1/dho/engagement/birthday/dismiss', {
      celebration_year: celebrationYear,
    });
  },
};
