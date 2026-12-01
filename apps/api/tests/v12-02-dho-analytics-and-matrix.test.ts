import { describe, it, expect } from 'vitest';
import {
  buildOrgTree,
  computeCycle360Analytics,
  detectVacationConflicts,
  formatMinutesToHHMM,
  generate360MatrixFromOrg,
  normalizeScoreToScale5,
  OrgUnitLeaderRow,
  OrgUnitMemberRow,
  OrgUnitRow,
} from '../src/modules/dho/dhoAnalyticsEngine.js';

describe('FASE V12-02 — Motor DHO (Organograma, Liderança Compartilhada, Matriz 360º, 9-Box & Portal do Líder)', () => {
  const sampleUnits: OrgUnitRow[] = [
    {
      id: 'u-dir',
      tenant_id: 't1',
      company_id: 'c1',
      parent_unit_id: null,
      department_id: null,
      cost_center_id: null,
      name: 'Diretoria de Operações',
      code: 'DIR-OP',
      description: null,
      unit_type: 'DIRECTORATE',
      approval_policy: 'ANY_LEADER',
      color_hex: '#1e3a8a',
      sort_order: 1,
      is_active: true,
    },
    {
      id: 'u-eng',
      tenant_id: 't1',
      company_id: 'c1',
      parent_unit_id: 'u-dir',
      department_id: null,
      cost_center_id: null,
      name: 'Engenharia & Produto',
      code: 'ENG',
      description: null,
      unit_type: 'AREA',
      approval_policy: 'ALL_LEADERS',
      color_hex: '#3366ff',
      sort_order: 2,
      is_active: true,
    },
  ];

  const sampleLeaders: OrgUnitLeaderRow[] = [
    {
      id: 'l-1',
      org_unit_id: 'u-dir',
      worker_id: 'w-diretor',
      leadership_type: 'PRIMARY',
      can_approve_vacations: true,
      can_approve_time_adjustments: true,
      can_view_time_bank: true,
      valid_from: '2026-01-01',
      valid_until: null,
      worker_name: 'Carlos Diretor',
    },
    {
      id: 'l-2',
      org_unit_id: 'u-eng',
      worker_id: 'w-lider-a',
      leadership_type: 'PRIMARY',
      can_approve_vacations: true,
      can_approve_time_adjustments: true,
      can_view_time_bank: true,
      valid_from: '2026-01-01',
      valid_until: null,
      worker_name: 'Ana Líder',
    },
    {
      id: 'l-3',
      org_unit_id: 'u-eng',
      worker_id: 'w-lider-b',
      leadership_type: 'CO_LEADER',
      can_approve_vacations: true,
      can_approve_time_adjustments: true,
      can_view_time_bank: true,
      valid_from: '2026-01-01',
      valid_until: null,
      worker_name: 'Bruno Co-Líder',
    },
    {
      id: 'l-4-expired',
      org_unit_id: 'u-eng',
      worker_id: 'w-interino-expirado',
      leadership_type: 'INTERIM',
      can_approve_vacations: true,
      can_approve_time_adjustments: true,
      can_view_time_bank: true,
      valid_from: '2025-01-01',
      valid_until: '2025-02-01',
      worker_name: 'Interino Antigo',
    },
  ];

  const sampleMembers: OrgUnitMemberRow[] = [
    {
      id: 'm-1',
      org_unit_id: 'u-eng',
      worker_id: 'w-dev-1',
      contract_id: 'ct-1',
      is_primary_unit: true,
      role_label: 'Dev Sênior',
      joined_at: '2026-01-01',
      worker_name: 'Diego Dev',
    },
    {
      id: 'm-2',
      org_unit_id: 'u-eng',
      worker_id: 'w-dev-2',
      contract_id: 'ct-2',
      is_primary_unit: true,
      role_label: 'QA Pleno',
      joined_at: '2026-01-01',
      worker_name: 'Elena QA',
    },
  ];

  it('buildOrgTree detecta liderança compartilhada, ignora interino vencido e calcula headcount acumulado', () => {
    const tree = buildOrgTree(sampleUnits, sampleLeaders, sampleMembers, '2026-12-01');
    expect(tree).toHaveLength(1);
    const dir = tree[0];
    expect(dir.id).toBe('u-dir');
    expect(dir.has_shared_leadership).toBe(false);
    // 1 diretor + 2 co-líderes ativos + 2 membros = 5 (interino vencido não entra)
    expect(dir.total_headcount).toBe(5);

    const eng = dir.children[0];
    expect(eng.id).toBe('u-eng');
    expect(eng.active_leaders_count).toBe(2);
    expect(eng.has_shared_leadership).toBe(true);
    expect(eng.direct_member_count).toBe(2);
    expect(eng.total_headcount).toBe(4);
  });

  it('generate360MatrixFromOrg gera avaliações para TODOS os co-líderes, subordinados, pares e escalonamento pai->filho', () => {
    const drafts = generate360MatrixFromOrg({
      units: sampleUnits,
      leaders: sampleLeaders,
      members: sampleMembers,
      cycleType: '360',
      allowPeerEvaluation: true,
      referenceDateISO: '2026-12-01',
    });

    // Interino expirado não pode entrar na matriz
    expect(drafts.some((d) => d.evaluator_worker_id === 'w-interino-expirado')).toBe(false);

    // Ambos os co-líderes avaliam w-dev-1
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-lider-a' &&
          d.evaluated_worker_id === 'w-dev-1' &&
          d.relationship_type === 'LEADER_TO_SUBORDINATE'
      )
    ).toBe(true);
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-lider-b' &&
          d.evaluated_worker_id === 'w-dev-1' &&
          d.relationship_type === 'LEADER_TO_SUBORDINATE'
      )
    ).toBe(true);

    // w-dev-1 avalia ambos os co-líderes (SUBORDINATE_TO_LEADER)
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-dev-1' &&
          d.evaluated_worker_id === 'w-lider-a' &&
          d.relationship_type === 'SUBORDINATE_TO_LEADER'
      )
    ).toBe(true);
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-dev-1' &&
          d.evaluated_worker_id === 'w-lider-b' &&
          d.relationship_type === 'SUBORDINATE_TO_LEADER'
      )
    ).toBe(true);

    // Co-líderes se avaliam como pares (PEER)
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-lider-a' &&
          d.evaluated_worker_id === 'w-lider-b' &&
          d.relationship_type === 'PEER'
      )
    ).toBe(true);

    // Diretor (pai) avalia ambos os co-líderes da unidade filha
    expect(
      drafts.some(
        (d) =>
          d.evaluator_worker_id === 'w-diretor' &&
          d.evaluated_worker_id === 'w-lider-a' &&
          d.relationship_type === 'LEADER_TO_SUBORDINATE'
      )
    ).toBe(true);

    // 5 participantes ativos => 5 autoavaliações (SELF)
    expect(drafts.filter((d) => d.relationship_type === 'SELF')).toHaveLength(5);
  });

  it('computeCycle360Analytics calcula 9-Box, Radar, Blind Spots, Heatmap e proteção de anonimato', () => {
    const workers = new Map([
      [
        'w-estrela',
        {
          worker_id: 'w-estrela',
          full_name: 'Maria Estrela',
          position_title: 'Tech Lead',
          org_unit_id: 'u-eng',
          org_unit_name: 'Engenharia',
          is_leader: true,
        },
      ],
      [
        'w-cego',
        {
          worker_id: 'w-cego',
          full_name: 'João Ponto Cego',
          position_title: 'Analista',
          org_unit_id: 'u-eng',
          org_unit_name: 'Engenharia',
          is_leader: false,
        },
      ],
    ]);

    const analytics = computeCycle360Analytics({
      cycle: {
        id: 'cyc-1',
        title: 'Ciclo 360º 2026',
        cycle_type: '360',
        status: 'CLOSED',
        weight_self: 20,
        weight_leader: 50,
        weight_subordinate: 20,
        weight_peer: 10,
        min_responses_anonymity: 2,
      },
      questions: [
        {
          id: 'q-perf',
          pillar: 'PERFORMANCE',
          category_snapshot: 'Entrega',
          question_text_snapshot: 'Qualidade de entrega?',
          answer_type: 'SCALE_1_5',
          weight: 1,
        },
        {
          id: 'q-pot',
          pillar: 'POTENTIAL',
          category_snapshot: 'Aprendizado',
          question_text_snapshot: 'Potencial de evolução?',
          answer_type: 'SCALE_1_5',
          weight: 1,
        },
        {
          id: 'q-open',
          pillar: 'CULTURE',
          category_snapshot: 'Feedback',
          question_text_snapshot: 'Pontos fortes?',
          answer_type: 'OPEN_TEXT',
          weight: 1,
        },
      ],
      assignments: [
        {
          id: 'a-1',
          evaluator_worker_id: 'w-estrela',
          evaluated_worker_id: 'w-estrela',
          relationship_type: 'SELF',
          org_unit_id: 'u-eng',
          status: 'SUBMITTED',
        },
        {
          id: 'a-2',
          evaluator_worker_id: 'w-diretor',
          evaluated_worker_id: 'w-estrela',
          relationship_type: 'LEADER_TO_SUBORDINATE',
          org_unit_id: 'u-eng',
          status: 'SUBMITTED',
        },
        {
          id: 'a-3',
          evaluator_worker_id: 'w-cego',
          evaluated_worker_id: 'w-cego',
          relationship_type: 'SELF',
          org_unit_id: 'u-eng',
          status: 'SUBMITTED',
        },
        {
          id: 'a-4',
          evaluator_worker_id: 'w-estrela',
          evaluated_worker_id: 'w-cego',
          relationship_type: 'LEADER_TO_SUBORDINATE',
          org_unit_id: 'u-eng',
          status: 'SUBMITTED',
        },
        {
          id: 'a-5',
          evaluator_worker_id: 'w-dev-2',
          evaluated_worker_id: 'w-estrela',
          relationship_type: 'SUBORDINATE_TO_LEADER',
          org_unit_id: 'u-eng',
          status: 'SUBMITTED',
        },
      ],
      answers: [
        // Maria Estrela: alta nota em tudo (Estrela 3_3)
        { assignment_id: 'a-1', cycle_question_id: 'q-perf', score_value: 4.5, text_answer: null },
        { assignment_id: 'a-1', cycle_question_id: 'q-pot', score_value: 4.5, text_answer: null },
        { assignment_id: 'a-2', cycle_question_id: 'q-perf', score_value: 5.0, text_answer: null },
        { assignment_id: 'a-2', cycle_question_id: 'q-pot', score_value: 4.8, text_answer: null },
        // 1 único subordinado respondendo comentário aberto (< min_responses_anonymity = 2) => anonymity_shielded = true
        { assignment_id: 'a-5', cycle_question_id: 'q-open', score_value: null, text_answer: 'Excelente liderança.' },
        // João Ponto Cego: autoavaliação 5.0 vs líder 2.0 (gap +3.0 => OVERESTIMATED)
        { assignment_id: 'a-3', cycle_question_id: 'q-perf', score_value: 5.0, text_answer: null },
        { assignment_id: 'a-3', cycle_question_id: 'q-pot', score_value: 5.0, text_answer: null },
        { assignment_id: 'a-4', cycle_question_id: 'q-perf', score_value: 2.0, text_answer: null },
        { assignment_id: 'a-4', cycle_question_id: 'q-pot', score_value: 2.0, text_answer: null },
      ],
      workers,
      units: new Map([['u-eng', { id: 'u-eng', name: 'Engenharia', color_hex: '#3366ff' }]]),
    });

    expect(analytics.kpis.adherence_rate).toBe(100);
    expect(analytics.kpis.evaluated_participants_count).toBe(2);

    const estrela = analytics.nine_box.participants.find((p) => p.worker_id === 'w-estrela')!;
    expect(estrela.box_code).toBe('3_3');
    expect(estrela.blind_spot_type).toBe('ALIGNED');

    const cego = analytics.nine_box.participants.find((p) => p.worker_id === 'w-cego')!;
    expect(cego.blind_spot_type).toBe('OVERESTIMATED');
    expect(cego.blind_spot_gap).toBe(3);
    expect(analytics.blind_spots).toHaveLength(1);
    expect(analytics.blind_spots[0].worker_id).toBe('w-cego');

    expect(analytics.nine_box.distribution).toHaveLength(9);
    expect(analytics.heatmap_by_unit).toHaveLength(1);
    expect(analytics.qualitative_highlights[0].anonymity_shielded).toBe(true);
  });

  it('normaliza escalas, formata banco de horas e detecta conflitos de férias no time', () => {
    expect(normalizeScoreToScale5(9, 'SCALE_1_10')).toBe(4.5);
    expect(normalizeScoreToScale5(1, 'YES_NO')).toBe(5);
    expect(formatMinutesToHHMM(860)).toBe('+14h 20m');
    expect(formatMinutesToHHMM(-190)).toBe('-03h 10m');

    const conflicts = detectVacationConflicts(
      { id: 'v1', worker_id: 'w1', start_date: '2026-07-10', end_date: '2026-07-24' },
      [
        {
          id: 'v1',
          worker_id: 'w1',
          worker_name: 'Ana',
          start_date: '2026-07-10',
          end_date: '2026-07-24',
          status: 'REQUESTED',
        },
        {
          id: 'v2',
          worker_id: 'w2',
          worker_name: 'Bruno',
          start_date: '2026-07-20',
          end_date: '2026-08-03',
          status: 'APPROVED',
        },
        {
          id: 'v3',
          worker_id: 'w3',
          worker_name: 'Carla (cancelada)',
          start_date: '2026-07-12',
          end_date: '2026-07-20',
          status: 'CANCELLED',
        },
      ]
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].worker_id).toBe('w2');
    expect(conflicts[0].overlap_days).toBe(5); // 20, 21, 22, 23, 24
  });
});
