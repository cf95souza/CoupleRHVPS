import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PILLAR_LABELS, QuestionPillar } from '../services/dho/dhoService';

const PILLARS: QuestionPillar[] = ['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'];

function fmtScore(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toFixed(2);
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportDhoResultsCsv(analytics: any, companyLabel: string): void {
  const headers = [
    'Colaborador',
    'Cargo',
    'Unidade',
    'Líder',
    'Desempenho (Eixo X)',
    'Potencial (Eixo Y)',
    'Nota Geral',
    'Quadrante 9-Box',
    'Autoavaliação',
    'Nota Outros',
    'Gap (Auto - Outros)',
    'Diagnóstico Percepção',
    ...PILLARS.map((p) => PILLAR_LABELS[p]),
    'Avaliações Recebidas',
  ];

  const rows = (analytics?.nine_box?.participants || []).map((p: any) => [
    p.full_name,
    p.position_title || '',
    p.org_unit_name || '',
    p.is_leader ? 'Sim' : 'Não',
    fmtScore(p.performance_score),
    fmtScore(p.potential_score),
    fmtScore(p.overall_score),
    `${p.box_code} - ${p.box_label}`,
    fmtScore(p.self_score),
    fmtScore(p.others_score),
    p.blind_spot_gap !== null && p.blind_spot_gap !== undefined ? Number(p.blind_spot_gap).toFixed(2) : '',
    p.blind_spot_type === 'OVERESTIMATED'
      ? 'Ponto Cego (Superestimado)'
      : p.blind_spot_type === 'UNDERESTIMATED'
        ? 'Potencial Oculto (Subestimado)'
        : p.blind_spot_type === 'ALIGNED'
          ? 'Alinhado'
          : 'Dados Insuficientes',
    ...PILLARS.map((pl) => fmtScore(p.pillar_scores?.[pl])),
    p.completed_evaluations_received ?? 0,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((line) => line.map(csvEscape).join(';')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = String(analytics?.cycle?.title || 'ciclo-360')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  a.href = url;
  a.download = `resultados-360-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function scoreHeatColor(score: number | null | undefined): [number, number, number] {
  if (score === null || score === undefined) return [241, 245, 249];
  if (score >= 4.0) return [209, 250, 229]; // Emerald light
  if (score >= 3.3) return [219, 234, 254]; // Blue light
  if (score >= 2.6) return [254, 243, 199]; // Amber light
  return [254, 226, 226]; // Red light
}

export function exportDhoExecutivePdf(analytics: any, companyLabel: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const dateStr = new Date().toLocaleDateString('pt-BR');
  const cycleTitle = analytics?.cycle?.title || 'Ciclo de Avaliação 360º';

  // ── PÁGINA 1: CAPA EXECUTIVA + KPIs + RADAR TABULAR + HEATMAP ──
  doc.setFillColor(12, 18, 34);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Relatório Executivo 360º — ${cycleTitle}`, 12, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${companyLabel}  ·  coupleRH Enterprise DHO  ·  CONFIDENCIAL (EXCLUSIVO GERÊNCIA DE RH)  ·  Emitido em ${dateStr}`,
    12,
    18.5
  );

  // 4 Cards KPI
  const kpis = analytics?.kpis || {};
  const kpiCards = [
    { label: 'TAXA DE ADESÃO', val: `${Number(kpis.adherence_rate || 0).toFixed(1)}%`, sub: `${kpis.submitted_assignments || 0}/${kpis.total_assignments || 0} concluídas` },
    { label: 'MÉDIA GERAL EMPRESA', val: `${fmtScore(kpis.company_average_score)} / 5.0`, sub: `${kpis.evaluated_participants_count || 0} avaliados` },
    { label: 'ÍNDICE DE LIDERANÇA', val: `${fmtScore(kpis.leadership_index)} / 5.0`, sub: 'Pilar Liderança consolidado' },
    { label: 'ALERTAS BLIND SPOTS', val: String(kpis.blind_spots_count || 0), sub: 'Lacunas |Auto - Outros| >= 0.8' },
  ];

  const cardW = (pageW - 24 - 12) / 4;
  kpiCards.forEach((c, idx) => {
    const x = 12 + idx * (cardW + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 29, cardW, 22, 2.5, 2.5, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(c.label, x + 4, 35);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(14);
    doc.text(c.val, x + 4, 43);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.text(c.sub, x + 4, 48.5);
  });

  // Tabela Comparativa Radar 360º por Pilar
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Comparativo Radar 360º por Pilar e Perspectiva (Escala 1 a 5)', 12, 60);

  const radarRows = (analytics?.radar_by_pillar || []).map((r: any) => [
    r.pillar_label,
    fmtScore(r.SELF),
    fmtScore(r.LEADER_TO_SUBORDINATE),
    fmtScore(r.SUBORDINATE_TO_LEADER),
    fmtScore(r.PEER),
    fmtScore(r.OVERALL),
  ]);

  autoTable(doc, {
    startY: 63,
    head: [['Pilar de Competência', 'Autoavaliação', 'Líderes', 'Liderados', 'Pares', 'Média Ponderada']],
    body: radarRows,
    styles: { fontSize: 8.5, cellPadding: 2.5, halign: 'center' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 68 } },
    headStyles: { fillColor: [26, 68, 245], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 12, right: 12 },
  });

  // Mapa de Calor por Unidade
  const afterRadarY = ((doc as any).lastAutoTable?.finalY || 112) + 8;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Mapa de Calor por Unidade do Organograma', 12, afterRadarY);

  const heatmapRows = (analytics?.heatmap_by_unit || []).map((u: any) => [
    u.org_unit_name,
    `${Number(u.adherence_rate || 0).toFixed(0)}%`,
    String(u.participants_count || 0),
    fmtScore(u.pillar_scores?.PERFORMANCE),
    fmtScore(u.pillar_scores?.POTENTIAL),
    fmtScore(u.pillar_scores?.CULTURE),
    fmtScore(u.pillar_scores?.LEADERSHIP),
    fmtScore(u.pillar_scores?.TECHNICAL),
    fmtScore(u.overall_score),
  ]);

  autoTable(doc, {
    startY: afterRadarY + 3,
    head: [['Unidade', 'Adesão', 'Pessoas', 'Desempenho', 'Potencial', 'Cultura', 'Liderança', 'Técnico', 'Geral']],
    body: heatmapRows.length > 0 ? heatmapRows : [['Sem unidades avaliadas neste ciclo', '—', '0', '—', '—', '—', '—', '—', '—']],
    styles: { fontSize: 8, cellPadding: 2.2, halign: 'center' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 58 } },
    headStyles: { fillColor: [15, 26, 87], textColor: 255, fontStyle: 'bold' },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index >= 3) {
        const num = parseFloat(String(hookData.cell.raw));
        if (!Number.isNaN(num)) {
          hookData.cell.styles.fillColor = scoreHeatColor(num);
          hookData.cell.styles.textColor = [15, 23, 42];
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 12, right: 12 },
  });

  // ── PÁGINA 2: MATRIZ 9-BOX + PARTICIPANTES + BLIND SPOTS ──
  doc.addPage('a4', 'landscape');
  doc.setFillColor(12, 18, 34);
  doc.rect(0, 0, pageW, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`Matriz 9-Box & Diagnóstico de Percepção (Blind Spots) — ${cycleTitle}`, 12, 11.5);

  const distRows = (analytics?.nine_box?.distribution || [])
    .filter((d: any) => d.count > 0)
    .map((d: any) => [d.box_code, d.label, String(d.count), `${Number(d.percentage).toFixed(1)}%`]);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('3. Distribuição Consolidada na Matriz 9-Box', 12, 26);

  autoTable(doc, {
    startY: 29,
    head: [['Quadrante', 'Classificação 9-Box', 'Colaboradores', '% do Total']],
    body: distRows.length > 0 ? distRows : [['—', 'Sem avaliações concluídas', '0', '0%']],
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [26, 68, 245], textColor: 255 },
    margin: { left: 12, right: 12 },
  });

  const afterDistY = ((doc as any).lastAutoTable?.finalY || 70) + 8;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('4. Classificação Individual dos Avaliados (Top & Pontos de Atenção)', 12, afterDistY);

  const partRows = (analytics?.nine_box?.participants || []).map((p: any) => [
    p.full_name,
    p.org_unit_name || '—',
    fmtScore(p.performance_score),
    fmtScore(p.potential_score),
    fmtScore(p.overall_score),
    p.box_label,
    p.blind_spot_gap !== null && p.blind_spot_gap !== undefined
      ? `${p.blind_spot_gap > 0 ? '+' : ''}${Number(p.blind_spot_gap).toFixed(2)}`
      : '—',
  ]);

  autoTable(doc, {
    startY: afterDistY + 3,
    head: [['Colaborador', 'Unidade', 'Desempenho', 'Potencial', 'Geral', 'Quadrante 9-Box', 'Gap Auto/Outros']],
    body: partRows.length > 0 ? partRows : [['Nenhum participante com avaliação concluída', '—', '—', '—', '—', '—', '—']],
    styles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: {
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold' },
      6: { halign: 'center' },
    },
    headStyles: { fillColor: [15, 26, 87], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 12, right: 12 },
  });

  const slug = String(cycleTitle)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  doc.save(`relatorio-executivo-360-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
