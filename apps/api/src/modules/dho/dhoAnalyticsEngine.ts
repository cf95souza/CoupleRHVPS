// ==============================================================================
// Motor Puro de DHO: Árvore do Organograma, Geração de Matriz 360º,
// Cálculo Ponderado, Matriz 9-Box, Radar de Competências, Blind Spots e Heatmap
// ==============================================================================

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

export interface OrgUnitRow {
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

export interface OrgUnitLeaderRow {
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

export interface OrgUnitMemberRow {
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

export interface OrgTreeNode extends OrgUnitRow {
  leaders: OrgUnitLeaderRow[];
  active_leaders_count: number;
  has_shared_leadership: boolean;
  members: OrgUnitMemberRow[];
  direct_member_count: number;
  total_headcount: number;
  children: OrgTreeNode[];
}

export interface GeneratedAssignmentDraft {
  evaluator_worker_id: string;
  evaluated_worker_id: string;
  relationship_type: RelationshipType;
  org_unit_id: string | null;
}

export function isLeaderActiveOnDate(
  leader: Pick<OrgUnitLeaderRow, 'valid_from' | 'valid_until'>,
  referenceDateISO: string = new Date().toISOString().slice(0, 10)
): boolean {
  const from = String(leader.valid_from || '').slice(0, 10);
  const until = leader.valid_until ? String(leader.valid_until).slice(0, 10) : null;
  if (from && from > referenceDateISO) return false;
  if (until && until < referenceDateISO) return false;
  return true;
}

/**
 * Constrói a árvore hierárquica do Organograma Vivo com contagem de headcount
 * acumulado (deduplicado por worker_id em cada subárvore) e detecção de liderança compartilhada.
 */
export function buildOrgTree(
  units: OrgUnitRow[],
  leaders: OrgUnitLeaderRow[],
  members: OrgUnitMemberRow[],
  referenceDateISO: string = new Date().toISOString().slice(0, 10)
): OrgTreeNode[] {
  const leadersByUnit = new Map<string, OrgUnitLeaderRow[]>();
  for (const l of leaders) {
    const arr = leadersByUnit.get(l.org_unit_id) ?? [];
    arr.push(l);
    leadersByUnit.set(l.org_unit_id, arr);
  }

  const membersByUnit = new Map<string, OrgUnitMemberRow[]>();
  for (const m of members) {
    const arr = membersByUnit.get(m.org_unit_id) ?? [];
    arr.push(m);
    membersByUnit.set(m.org_unit_id, arr);
  }

  const nodeMap = new Map<string, OrgTreeNode>();
  for (const u of units) {
    const unitLeaders = (leadersByUnit.get(u.id) ?? []).sort((a, b) => {
      const rank: Record<LeadershipType, number> = { PRIMARY: 0, CO_LEADER: 1, INTERIM: 2 };
      return rank[a.leadership_type] - rank[b.leadership_type];
    });
    const activeLeaders = unitLeaders.filter((l) => isLeaderActiveOnDate(l, referenceDateISO));
    const unitMembers = (membersByUnit.get(u.id) ?? []).sort((a, b) =>
      (a.worker_name || '').localeCompare(b.worker_name || '', 'pt-BR')
    );

    nodeMap.set(u.id, {
      ...u,
      leaders: unitLeaders,
      active_leaders_count: activeLeaders.length,
      has_shared_leadership: activeLeaders.length >= 2,
      members: unitMembers,
      direct_member_count: unitMembers.length,
      total_headcount: 0,
      children: [],
    });
  }

  const roots: OrgTreeNode[] = [];
  for (const node of nodeMap.values()) {
    if (node.parent_unit_id && nodeMap.has(node.parent_unit_id)) {
      nodeMap.get(node.parent_unit_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (nodes: OrgTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
    for (const n of nodes) sortNodes(n.children);
  };
  sortNodes(roots);

  const computeSubtreeWorkers = (node: OrgTreeNode): Set<string> => {
    const workerIds = new Set<string>();
    for (const l of node.leaders) {
      if (isLeaderActiveOnDate(l, referenceDateISO)) workerIds.add(l.worker_id);
    }
    for (const m of node.members) {
      workerIds.add(m.worker_id);
    }
    for (const child of node.children) {
      const childSet = computeSubtreeWorkers(child);
      for (const wid of childSet) workerIds.add(wid);
    }
    node.total_headcount = workerIds.size;
    return workerIds;
  };

  for (const root of roots) {
    computeSubtreeWorkers(root);
  }

  return roots;
}

/**
 * Gera automaticamente a Matriz de Atribuições 90º / 180º / 360º a partir do Organograma Vivo,
 * respeitando Liderança Compartilhada (todos os co-líderes avaliam e são avaliados),
 * vigência de líderes interinos e hierarquia pai -> filho entre líderes.
 */
export function generate360MatrixFromOrg(params: {
  units: OrgUnitRow[];
  leaders: OrgUnitLeaderRow[];
  members: OrgUnitMemberRow[];
  cycleType: EvaluationCycleType;
  allowPeerEvaluation: boolean;
  referenceDateISO?: string;
}): GeneratedAssignmentDraft[] {
  const refDate = params.referenceDateISO ?? new Date().toISOString().slice(0, 10);
  const activeUnits = params.units.filter((u) => u.is_active);
  const activeUnitMap = new Map(activeUnits.map((u) => [u.id, u]));

  const activeLeadersByUnit = new Map<string, OrgUnitLeaderRow[]>();
  for (const l of params.leaders) {
    if (!activeUnitMap.has(l.org_unit_id)) continue;
    if (!isLeaderActiveOnDate(l, refDate)) continue;
    const arr = activeLeadersByUnit.get(l.org_unit_id) ?? [];
    arr.push(l);
    activeLeadersByUnit.set(l.org_unit_id, arr);
  }

  const membersByUnit = new Map<string, OrgUnitMemberRow[]>();
  for (const m of params.members) {
    if (!activeUnitMap.has(m.org_unit_id)) continue;
    const arr = membersByUnit.get(m.org_unit_id) ?? [];
    arr.push(m);
    membersByUnit.set(m.org_unit_id, arr);
  }

  const seen = new Set<string>();
  const drafts: GeneratedAssignmentDraft[] = [];
  const allParticipants = new Map<string, string | null>(); // worker_id -> primary org_unit_id

  const addDraft = (
    evaluator_worker_id: string,
    evaluated_worker_id: string,
    relationship_type: RelationshipType,
    org_unit_id: string | null
  ) => {
    if (relationship_type === 'SELF' && evaluator_worker_id !== evaluated_worker_id) return;
    if (relationship_type !== 'SELF' && evaluator_worker_id === evaluated_worker_id) return;
    const key = `${evaluator_worker_id}|${evaluated_worker_id}|${relationship_type}`;
    if (seen.has(key)) return;
    seen.add(key);
    drafts.push({ evaluator_worker_id, evaluated_worker_id, relationship_type, org_unit_id });
  };

  for (const unit of activeUnits) {
    const unitLeaders = activeLeadersByUnit.get(unit.id) ?? [];
    const unitMembers = membersByUnit.get(unit.id) ?? [];

    for (const l of unitLeaders) {
      if (!allParticipants.has(l.worker_id)) allParticipants.set(l.worker_id, unit.id);
    }
    for (const m of unitMembers) {
      if (!allParticipants.has(m.worker_id) || m.is_primary_unit) {
        allParticipants.set(m.worker_id, unit.id);
      }
    }

    // 1. Líder(es) <-> Membros da mesma unidade (suporte nativo a liderança compartilhada)
    for (const l of unitLeaders) {
      for (const m of unitMembers) {
        if (l.worker_id === m.worker_id) continue;
        addDraft(l.worker_id, m.worker_id, 'LEADER_TO_SUBORDINATE', unit.id);
        if (params.cycleType === '360') {
          addDraft(m.worker_id, l.worker_id, 'SUBORDINATE_TO_LEADER', unit.id);
        }
      }
    }

    // 2. Líder(es) da unidade pai <-> Líder(es) desta unidade filha
    if (unit.parent_unit_id && activeUnitMap.has(unit.parent_unit_id)) {
      const parentLeaders = activeLeadersByUnit.get(unit.parent_unit_id) ?? [];
      for (const pl of parentLeaders) {
        for (const cl of unitLeaders) {
          if (pl.worker_id === cl.worker_id) continue;
          addDraft(pl.worker_id, cl.worker_id, 'LEADER_TO_SUBORDINATE', unit.id);
          if (params.cycleType === '360') {
            addDraft(cl.worker_id, pl.worker_id, 'SUBORDINATE_TO_LEADER', unit.id);
          }
        }
      }
    }

    // 3. Pares (PEER): somente em ciclo 360º com allowPeerEvaluation ativo
    if (params.cycleType === '360' && params.allowPeerEvaluation) {
      // Membros da mesma unidade se avaliam mutuamente (excluindo líderes da própria unidade)
      const leaderIds = new Set(unitLeaders.map((l) => l.worker_id));
      const nonLeaderMembers = unitMembers.filter((m) => !leaderIds.has(m.worker_id));
      for (let i = 0; i < nonLeaderMembers.length; i++) {
        for (let j = 0; j < nonLeaderMembers.length; j++) {
          if (i === j) continue;
          addDraft(nonLeaderMembers[i].worker_id, nonLeaderMembers[j].worker_id, 'PEER', unit.id);
        }
      }
      // Co-líderes da mesma unidade se avaliam como pares (Liderança Compartilhada)
      for (let i = 0; i < unitLeaders.length; i++) {
        for (let j = 0; j < unitLeaders.length; j++) {
          if (i === j) continue;
          addDraft(unitLeaders[i].worker_id, unitLeaders[j].worker_id, 'PEER', unit.id);
        }
      }
    }
  }

  // 4. Autoavaliação (SELF): para ciclos 180º e 360º
  if (params.cycleType === '180' || params.cycleType === '360') {
    for (const [workerId, unitId] of allParticipants.entries()) {
      addDraft(workerId, workerId, 'SELF', unitId);
    }
  }

  return drafts;
}

// ==============================================================================
// Motor de Analytics 360º (9-Box, Radar, Blind Spots, Mapa de Calor)
// ==============================================================================

export interface CycleAnalyticsInput {
  cycle: {
    id: string;
    title: string;
    cycle_type: EvaluationCycleType;
    status: string;
    weight_self: number;
    weight_leader: number;
    weight_subordinate: number;
    weight_peer: number;
    min_responses_anonymity: number;
  };
  questions: Array<{
    id: string;
    pillar: QuestionPillar;
    category_snapshot: string;
    question_text_snapshot: string;
    answer_type: QuestionAnswerType;
    weight: number;
  }>;
  assignments: Array<{
    id: string;
    evaluator_worker_id: string;
    evaluated_worker_id: string;
    relationship_type: RelationshipType;
    org_unit_id: string | null;
    status: string;
  }>;
  answers: Array<{
    assignment_id: string;
    cycle_question_id: string;
    score_value: number | null;
    text_answer: string | null;
  }>;
  workers: Map<
    string,
    {
      worker_id: string;
      full_name: string;
      position_title: string | null;
      org_unit_id: string | null;
      org_unit_name: string | null;
      is_leader: boolean;
    }
  >;
  units: Map<string, { id: string; name: string; color_hex: string }>;
}

export interface NineBoxParticipant {
  worker_id: string;
  full_name: string;
  position_title: string | null;
  org_unit_id: string | null;
  org_unit_name: string | null;
  is_leader: boolean;
  performance_score: number; // 1.00 .. 5.00
  potential_score: number; // 1.00 .. 5.00
  overall_score: number; // 1.00 .. 5.00
  self_score: number | null;
  others_score: number | null;
  blind_spot_gap: number | null; // self - others
  blind_spot_type: 'ALIGNED' | 'OVERESTIMATED' | 'UNDERESTIMATED' | 'INSUFFICIENT_DATA';
  box_x: 1 | 2 | 3; // 1=Baixo, 2=Médio, 3=Alto
  box_y: 1 | 2 | 3; // 1=Baixo, 2=Médio, 3=Alto
  box_code: string; // ex: "3_3"
  box_label: string;
  perspective_scores: Record<RelationshipType, number | null>;
  pillar_scores: Record<QuestionPillar, number | null>;
  completed_evaluations_received: number;
}

export interface BlindSpotAlert {
  worker_id: string;
  full_name: string;
  org_unit_name: string | null;
  self_score: number;
  others_score: number;
  gap: number;
  direction: 'OVERESTIMATED' | 'UNDERESTIMATED';
}

export interface UnitHeatmapRow {
  org_unit_id: string;
  org_unit_name: string;
  color_hex: string;
  adherence_rate: number;
  participants_count: number;
  overall_score: number | null;
  pillar_scores: Record<QuestionPillar, number | null>;
}

export interface Cycle360AnalyticsResult {
  kpis: {
    total_assignments: number;
    submitted_assignments: number;
    adherence_rate: number;
    evaluated_participants_count: number;
    company_average_score: number | null;
    leadership_index: number | null;
    blind_spots_count: number;
  };
  radar_by_pillar: Array<{
    pillar: QuestionPillar;
    pillar_label: string;
    SELF: number | null;
    LEADER_TO_SUBORDINATE: number | null;
    SUBORDINATE_TO_LEADER: number | null;
    PEER: number | null;
    OVERALL: number | null;
  }>;
  nine_box: {
    distribution: Array<{
      box_code: string;
      box_x: 1 | 2 | 3;
      box_y: 1 | 2 | 3;
      label: string;
      count: number;
      percentage: number;
    }>;
    participants: NineBoxParticipant[];
  };
  blind_spots: BlindSpotAlert[];
  heatmap_by_unit: UnitHeatmapRow[];
  qualitative_highlights: Array<{
    evaluated_worker_id: string;
    evaluated_name: string;
    relationship_type: RelationshipType;
    question_text: string;
    text_answer: string;
    anonymity_shielded: boolean;
  }>;
}

const PILLARS: QuestionPillar[] = ['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'];
const RELATIONSHIPS: RelationshipType[] = [
  'SELF',
  'LEADER_TO_SUBORDINATE',
  'SUBORDINATE_TO_LEADER',
  'PEER',
];

export const PILLAR_LABELS_PT: Record<QuestionPillar, string> = {
  PERFORMANCE: 'Desempenho & Entrega',
  POTENTIAL: 'Potencial & Evolução',
  CULTURE: 'Cultura & Colaboração',
  LEADERSHIP: 'Liderança',
  TECHNICAL: 'Domínio Técnico',
};

const NINE_BOX_LABELS: Record<string, string> = {
  '1_1': 'Insuficiente / Risco',
  '2_1': 'Eficaz / Mantenedor',
  '3_1': 'Especialista / Alto Desempenho',
  '1_2': 'Questionável / Em Observação',
  '2_2': 'Profissional Chave (Core)',
  '3_2': 'Forte Desempenho',
  '1_3': 'Enigma / Alto Potencial em Adaptação',
  '2_3': 'Forte Potencial / Em Ascensão',
  '3_3': 'Estrela / Alto Desempenho & Potencial',
};

export function normalizeScoreToScale5(
  score: number | null,
  answerType: QuestionAnswerType
): number | null {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return null;
  const num = Number(score);
  if (answerType === 'SCALE_1_5') return Math.max(1, Math.min(5, num));
  if (answerType === 'SCALE_1_10') return Math.max(1, Math.min(5, Number((num / 2).toFixed(2))));
  if (answerType === 'YES_NO') return num >= 1 ? 5 : 1;
  return null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function scoreToAxisLevel(score: number): 1 | 2 | 3 {
  if (score < 2.6) return 1;
  if (score < 3.8) return 2;
  return 3;
}

function weightedAverage(items: Array<{ value: number; weight: number }>): number | null {
  if (items.length === 0) return null;
  let num = 0;
  let den = 0;
  for (const item of items) {
    const w = item.weight > 0 ? item.weight : 1;
    num += item.value * w;
    den += w;
  }
  return den > 0 ? round2(num / den) : null;
}

export function computeCycle360Analytics(input: CycleAnalyticsInput): Cycle360AnalyticsResult {
  const questionMap = new Map(input.questions.map((q) => [q.id, q]));
  const activeAssignments = input.assignments.filter((a) => a.status !== 'EXEMPT');
  const submittedAssignments = activeAssignments.filter((a) => a.status === 'SUBMITTED');
  const submittedAssignmentMap = new Map(submittedAssignments.map((a) => [a.id, a]));

  const perspectiveWeights: Record<RelationshipType, number> = {
    SELF: Number(input.cycle.weight_self) || 0,
    LEADER_TO_SUBORDINATE: Number(input.cycle.weight_leader) || 0,
    SUBORDINATE_TO_LEADER: Number(input.cycle.weight_subordinate) || 0,
    PEER: Number(input.cycle.weight_peer) || 0,
  };

  // Agrupamento de respostas numéricas somente de avaliações SUBMITTED
  type ScoreEntry = { value: number; weight: number; pillar: QuestionPillar; rel: RelationshipType };
  const scoresByEvaluated = new Map<string, ScoreEntry[]>();
  const globalByPillarAndRel = new Map<string, Array<{ value: number; weight: number }>>();
  const submittedCountByEvaluatedAndRel = new Map<string, number>();

  for (const a of submittedAssignments) {
    const k = `${a.evaluated_worker_id}|${a.relationship_type}`;
    submittedCountByEvaluatedAndRel.set(k, (submittedCountByEvaluatedAndRel.get(k) ?? 0) + 1);
  }

  const qualitative_highlights: Cycle360AnalyticsResult['qualitative_highlights'] = [];

  for (const ans of input.answers) {
    const assignment = submittedAssignmentMap.get(ans.assignment_id);
    if (!assignment) continue;
    const q = questionMap.get(ans.cycle_question_id);
    if (!q) continue;

    if (q.answer_type === 'OPEN_TEXT' && ans.text_answer && ans.text_answer.trim().length > 0) {
      const workerInfo = input.workers.get(assignment.evaluated_worker_id);
      const countInRel =
        submittedCountByEvaluatedAndRel.get(
          `${assignment.evaluated_worker_id}|${assignment.relationship_type}`
        ) ?? 0;
      const isPeerOrSub =
        assignment.relationship_type === 'SUBORDINATE_TO_LEADER' ||
        assignment.relationship_type === 'PEER';
      qualitative_highlights.push({
        evaluated_worker_id: assignment.evaluated_worker_id,
        evaluated_name: workerInfo?.full_name || 'Colaborador',
        relationship_type: assignment.relationship_type,
        question_text: q.question_text_snapshot,
        text_answer: ans.text_answer.trim(),
        anonymity_shielded:
          isPeerOrSub && countInRel < Math.max(1, input.cycle.min_responses_anonymity),
      });
      continue;
    }

    const norm = normalizeScoreToScale5(ans.score_value, q.answer_type);
    if (norm === null) continue;

    const list = scoresByEvaluated.get(assignment.evaluated_worker_id) ?? [];
    list.push({
      value: norm,
      weight: Number(q.weight) || 1,
      pillar: q.pillar,
      rel: assignment.relationship_type,
    });
    scoresByEvaluated.set(assignment.evaluated_worker_id, list);

    const gKey = `${q.pillar}|${assignment.relationship_type}`;
    const gList = globalByPillarAndRel.get(gKey) ?? [];
    gList.push({ value: norm, weight: Number(q.weight) || 1 });
    globalByPillarAndRel.set(gKey, gList);
  }

  // Radar global por pilar e perspectiva
  const radar_by_pillar = PILLARS.map((pillar) => {
    const selfAvg = weightedAverage(globalByPillarAndRel.get(`${pillar}|SELF`) ?? []);
    const leaderAvg = weightedAverage(
      globalByPillarAndRel.get(`${pillar}|LEADER_TO_SUBORDINATE`) ?? []
    );
    const subAvg = weightedAverage(
      globalByPillarAndRel.get(`${pillar}|SUBORDINATE_TO_LEADER`) ?? []
    );
    const peerAvg = weightedAverage(globalByPillarAndRel.get(`${pillar}|PEER`) ?? []);

    const overallParts: Array<{ value: number; weight: number }> = [];
    if (selfAvg !== null && perspectiveWeights.SELF > 0)
      overallParts.push({ value: selfAvg, weight: perspectiveWeights.SELF });
    if (leaderAvg !== null && perspectiveWeights.LEADER_TO_SUBORDINATE > 0)
      overallParts.push({ value: leaderAvg, weight: perspectiveWeights.LEADER_TO_SUBORDINATE });
    if (subAvg !== null && perspectiveWeights.SUBORDINATE_TO_LEADER > 0)
      overallParts.push({ value: subAvg, weight: perspectiveWeights.SUBORDINATE_TO_LEADER });
    if (peerAvg !== null && perspectiveWeights.PEER > 0)
      overallParts.push({ value: peerAvg, weight: perspectiveWeights.PEER });

    return {
      pillar,
      pillar_label: PILLAR_LABELS_PT[pillar],
      SELF: selfAvg,
      LEADER_TO_SUBORDINATE: leaderAvg,
      SUBORDINATE_TO_LEADER: subAvg,
      PEER: peerAvg,
      OVERALL: weightedAverage(overallParts),
    };
  });

  // Cálculo individual por colaborador avaliado (9-Box + Blind Spots)
  const participants: NineBoxParticipant[] = [];
  const blind_spots: BlindSpotAlert[] = [];

  for (const [workerId, entries] of scoresByEvaluated.entries()) {
    const info = input.workers.get(workerId);

    const perspective_scores: Record<RelationshipType, number | null> = {
      SELF: null,
      LEADER_TO_SUBORDINATE: null,
      SUBORDINATE_TO_LEADER: null,
      PEER: null,
    };

    for (const rel of RELATIONSHIPS) {
      perspective_scores[rel] = weightedAverage(
        entries.filter((e) => e.rel === rel).map((e) => ({ value: e.value, weight: e.weight }))
      );
    }

    const overallParts: Array<{ value: number; weight: number }> = [];
    const othersParts: Array<{ value: number; weight: number }> = [];
    for (const rel of RELATIONSHIPS) {
      const val = perspective_scores[rel];
      if (val === null) continue;
      const w = perspectiveWeights[rel] > 0 ? perspectiveWeights[rel] : 1;
      overallParts.push({ value: val, weight: w });
      if (rel !== 'SELF') othersParts.push({ value: val, weight: w });
    }

    const overall_score = weightedAverage(overallParts);
    if (overall_score === null) continue;

    const pillar_scores: Record<QuestionPillar, number | null> = {
      PERFORMANCE: null,
      POTENTIAL: null,
      CULTURE: null,
      LEADERSHIP: null,
      TECHNICAL: null,
    };
    for (const pillar of PILLARS) {
      const perRelParts: Array<{ value: number; weight: number }> = [];
      for (const rel of RELATIONSHIPS) {
        const avgRelPillar = weightedAverage(
          entries
            .filter((e) => e.pillar === pillar && e.rel === rel)
            .map((e) => ({ value: e.value, weight: e.weight }))
        );
        if (avgRelPillar !== null) {
          perRelParts.push({
            value: avgRelPillar,
            weight: perspectiveWeights[rel] > 0 ? perspectiveWeights[rel] : 1,
          });
        }
      }
      pillar_scores[pillar] = weightedAverage(perRelParts);
    }

    // Eixo X (Desempenho): PERFORMANCE + TECHNICAL (fallback overall)
    const perfParts: Array<{ value: number; weight: number }> = [];
    if (pillar_scores.PERFORMANCE !== null)
      perfParts.push({ value: pillar_scores.PERFORMANCE, weight: 0.7 });
    if (pillar_scores.TECHNICAL !== null)
      perfParts.push({ value: pillar_scores.TECHNICAL, weight: 0.3 });
    const performance_score = weightedAverage(perfParts) ?? overall_score;

    // Eixo Y (Potencial): POTENTIAL + CULTURE + LEADERSHIP (fallback overall)
    const potParts: Array<{ value: number; weight: number }> = [];
    if (pillar_scores.POTENTIAL !== null)
      potParts.push({ value: pillar_scores.POTENTIAL, weight: 0.55 });
    if (pillar_scores.CULTURE !== null)
      potParts.push({ value: pillar_scores.CULTURE, weight: 0.25 });
    if (pillar_scores.LEADERSHIP !== null)
      potParts.push({ value: pillar_scores.LEADERSHIP, weight: 0.2 });
    const potential_score = weightedAverage(potParts) ?? overall_score;

    const self_score = perspective_scores.SELF;
    const others_score = weightedAverage(othersParts);
    let blind_spot_gap: number | null = null;
    let blind_spot_type: NineBoxParticipant['blind_spot_type'] = 'INSUFFICIENT_DATA';

    if (self_score !== null && others_score !== null) {
      blind_spot_gap = round2(self_score - others_score);
      if (blind_spot_gap >= 0.8) {
        blind_spot_type = 'OVERESTIMATED';
        blind_spots.push({
          worker_id: workerId,
          full_name: info?.full_name || 'Colaborador',
          org_unit_name: info?.org_unit_name || null,
          self_score,
          others_score,
          gap: blind_spot_gap,
          direction: 'OVERESTIMATED',
        });
      } else if (blind_spot_gap <= -0.8) {
        blind_spot_type = 'UNDERESTIMATED';
        blind_spots.push({
          worker_id: workerId,
          full_name: info?.full_name || 'Colaborador',
          org_unit_name: info?.org_unit_name || null,
          self_score,
          others_score,
          gap: blind_spot_gap,
          direction: 'UNDERESTIMATED',
        });
      } else {
        blind_spot_type = 'ALIGNED';
      }
    }

    const box_x = scoreToAxisLevel(performance_score);
    const box_y = scoreToAxisLevel(potential_score);
    const box_code = `${box_x}_${box_y}`;

    const completedReceived = submittedAssignments.filter(
      (a) => a.evaluated_worker_id === workerId
    ).length;

    participants.push({
      worker_id: workerId,
      full_name: info?.full_name || 'Colaborador',
      position_title: info?.position_title || null,
      org_unit_id: info?.org_unit_id || null,
      org_unit_name: info?.org_unit_name || null,
      is_leader: info?.is_leader ?? false,
      performance_score,
      potential_score,
      overall_score,
      self_score,
      others_score,
      blind_spot_gap,
      blind_spot_type,
      box_x,
      box_y,
      box_code,
      box_label: NINE_BOX_LABELS[box_code] || 'Classificado',
      perspective_scores,
      pillar_scores,
      completed_evaluations_received: completedReceived,
    });
  }

  participants.sort((a, b) => b.overall_score - a.overall_score);
  blind_spots.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

  // Distribuição 9-Box (todos os 9 quadrantes sempre presentes)
  const distribution: Cycle360AnalyticsResult['nine_box']['distribution'] = [];
  for (const y of [3, 2, 1] as const) {
    for (const x of [1, 2, 3] as const) {
      const code = `${x}_${y}`;
      const count = participants.filter((p) => p.box_code === code).length;
      distribution.push({
        box_code: code,
        box_x: x,
        box_y: y,
        label: NINE_BOX_LABELS[code],
        count,
        percentage: participants.length > 0 ? round2((count / participants.length) * 100) : 0,
      });
    }
  }

  // Mapa de Calor por Unidade do Organograma
  const unitIdsInCycle = new Set<string>();
  for (const a of activeAssignments) {
    if (a.org_unit_id) unitIdsInCycle.add(a.org_unit_id);
  }
  for (const p of participants) {
    if (p.org_unit_id) unitIdsInCycle.add(p.org_unit_id);
  }

  const heatmap_by_unit: UnitHeatmapRow[] = Array.from(unitIdsInCycle)
    .map((unitId) => {
      const unitInfo = input.units.get(unitId);
      const unitAssignments = activeAssignments.filter((a) => a.org_unit_id === unitId);
      const unitSubmitted = unitAssignments.filter((a) => a.status === 'SUBMITTED');
      const unitParticipants = participants.filter((p) => p.org_unit_id === unitId);

      const pillar_scores: Record<QuestionPillar, number | null> = {
        PERFORMANCE: null,
        POTENTIAL: null,
        CULTURE: null,
        LEADERSHIP: null,
        TECHNICAL: null,
      };
      for (const pillar of PILLARS) {
        const vals = unitParticipants
          .map((p) => p.pillar_scores[pillar])
          .filter((v): v is number => v !== null)
          .map((value) => ({ value, weight: 1 }));
        pillar_scores[pillar] = weightedAverage(vals);
      }

      const overall_score = weightedAverage(
        unitParticipants.map((p) => ({ value: p.overall_score, weight: 1 }))
      );

      return {
        org_unit_id: unitId,
        org_unit_name: unitInfo?.name || 'Unidade',
        color_hex: unitInfo?.color_hex || '#3366ff',
        adherence_rate:
          unitAssignments.length > 0
            ? round2((unitSubmitted.length / unitAssignments.length) * 100)
            : 0,
        participants_count: unitParticipants.length,
        overall_score,
        pillar_scores,
      };
    })
    .sort((a, b) => (b.overall_score ?? 0) - (a.overall_score ?? 0));

  const leadershipRadar = radar_by_pillar.find((r) => r.pillar === 'LEADERSHIP');
  const companyAverage = weightedAverage(
    participants.map((p) => ({ value: p.overall_score, weight: 1 }))
  );

  return {
    kpis: {
      total_assignments: activeAssignments.length,
      submitted_assignments: submittedAssignments.length,
      adherence_rate:
        activeAssignments.length > 0
          ? round2((submittedAssignments.length / activeAssignments.length) * 100)
          : 0,
      evaluated_participants_count: participants.length,
      company_average_score: companyAverage,
      leadership_index: leadershipRadar?.OVERALL ?? null,
      blind_spots_count: blind_spots.length,
    },
    radar_by_pillar,
    nine_box: {
      distribution,
      participants,
    },
    blind_spots,
    heatmap_by_unit,
    qualitative_highlights,
  };
}

// ==============================================================================
// Helpers Puros do Portal do Líder (Banco de Horas & Conflito de Férias)
// ==============================================================================

export function formatMinutesToHHMM(totalMinutes: number): string {
  const safe = Number.isFinite(totalMinutes) ? Math.trunc(totalMinutes) : 0;
  const sign = safe < 0 ? '-' : '+';
  const abs = Math.abs(safe);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return `${sign}${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

export interface VacationIntervalItem {
  id: string;
  worker_id: string;
  worker_name: string;
  start_date: string;
  end_date: string;
  status: string;
  leader_status?: string;
}

export interface VacationConflict {
  schedule_id: string;
  worker_id: string;
  worker_name: string;
  start_date: string;
  end_date: string;
  overlap_days: number;
}

/**
 * Detecta sobreposição de datas de férias entre um pedido alvo e outros
 * membros da mesma equipe (descartando cancelados e recusados).
 */
export function detectVacationConflicts(
  target: Pick<VacationIntervalItem, 'id' | 'worker_id' | 'start_date' | 'end_date'>,
  teamVacations: VacationIntervalItem[]
): VacationConflict[] {
  const tStart = new Date(`${target.start_date.slice(0, 10)}T00:00:00Z`).getTime();
  const tEnd = new Date(`${target.end_date.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(tStart) || Number.isNaN(tEnd)) return [];

  const conflicts: VacationConflict[] = [];
  const DAY_MS = 86_400_000;

  for (const item of teamVacations) {
    if (item.id === target.id || item.worker_id === target.worker_id) continue;
    if (item.status === 'CANCELLED' || item.leader_status === 'REJECTED_BY_LEADER') continue;

    const iStart = new Date(`${item.start_date.slice(0, 10)}T00:00:00Z`).getTime();
    const iEnd = new Date(`${item.end_date.slice(0, 10)}T00:00:00Z`).getTime();
    if (Number.isNaN(iStart) || Number.isNaN(iEnd)) continue;

    const overlapStart = Math.max(tStart, iStart);
    const overlapEnd = Math.min(tEnd, iEnd);
    if (overlapStart <= overlapEnd) {
      const overlap_days = Math.floor((overlapEnd - overlapStart) / DAY_MS) + 1;
      conflicts.push({
        schedule_id: item.id,
        worker_id: item.worker_id,
        worker_name: item.worker_name,
        start_date: item.start_date.slice(0, 10),
        end_date: item.end_date.slice(0, 10),
        overlap_days,
      });
    }
  }

  return conflicts;
}
