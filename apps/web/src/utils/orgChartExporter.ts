import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  APPROVAL_POLICY_LABELS,
  LEADERSHIP_TYPE_LABELS,
  OrgTreeNode,
  UNIT_TYPE_LABELS,
} from '../services/dho/dhoService';

interface PositionedNode {
  node: OrgTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  parentX?: number;
  parentY?: number;
}

const NODE_W = 240;
const NODE_H = 112;
const H_GAP = 28;
const V_GAP = 56;
const PADDING = 40;

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(text: string, maxLen: number): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function measureSubtreeWidth(node: OrgTreeNode): number {
  if (!node.children || node.children.length === 0) return NODE_W;
  const childrenWidth = node.children.reduce((acc, c, idx) => {
    return acc + measureSubtreeWidth(c) + (idx > 0 ? H_GAP : 0);
  }, 0);
  return Math.max(NODE_W, childrenWidth);
}

function layoutTree(roots: OrgTreeNode[]): {
  nodes: PositionedNode[];
  totalWidth: number;
  totalHeight: number;
} {
  const positioned: PositionedNode[] = [];
  let maxRight = 0;
  let maxBottom = 0;

  const place = (
    node: OrgTreeNode,
    leftX: number,
    topY: number,
    parentCenterX?: number,
    parentBottomY?: number
  ) => {
    const subW = measureSubtreeWidth(node);
    const x = leftX + (subW - NODE_W) / 2;
    const y = topY;

    positioned.push({
      node,
      x,
      y,
      width: NODE_W,
      height: NODE_H,
      parentX: parentCenterX,
      parentY: parentBottomY,
    });

    maxRight = Math.max(maxRight, x + NODE_W);
    maxBottom = Math.max(maxBottom, y + NODE_H);

    if (node.children && node.children.length > 0) {
      const childrenTotalW = node.children.reduce(
        (acc, c, i) => acc + measureSubtreeWidth(c) + (i > 0 ? H_GAP : 0),
        0
      );
      let cursorX = leftX + Math.max(0, (subW - childrenTotalW) / 2);
      const childTopY = y + NODE_H + V_GAP;

      for (const child of node.children) {
        const cw = measureSubtreeWidth(child);
        place(child, cursorX, childTopY, x + NODE_W / 2, y + NODE_H);
        cursorX += cw + H_GAP;
      }
    }
  };

  let rootCursorX = PADDING;
  for (const root of roots) {
    const rw = measureSubtreeWidth(root);
    place(root, rootCursorX, PADDING + 60);
    rootCursorX += rw + H_GAP * 2;
  }

  return {
    nodes: positioned,
    totalWidth: Math.max(960, maxRight + PADDING),
    totalHeight: Math.max(420, maxBottom + PADDING),
  };
}

function buildOrgChartSvg(roots: OrgTreeNode[], companyLabel: string): {
  svg: string;
  width: number;
  height: number;
} {
  const { nodes, totalWidth, totalHeight } = layoutTree(roots);
  const dateStr = new Date().toLocaleDateString('pt-BR');

  const connectorsSvg = nodes
    .filter((n) => n.parentX !== undefined && n.parentY !== undefined)
    .map((n) => {
      const cx = n.x + n.width / 2;
      const midY = (n.parentY! + n.y) / 2;
      return `<path d="M ${n.parentX} ${n.parentY} L ${n.parentX} ${midY} L ${cx} ${midY} L ${cx} ${n.y}" fill="none" stroke="#94a3b8" stroke-width="2" />`;
    })
    .join('\n');

  const cardsSvg = nodes
    .map((p) => {
      const u = p.node;
      const accent = /^#[0-9a-fA-F]{6}$/.test(u.color_hex) ? u.color_hex : '#3366ff';
      const typeLabel = UNIT_TYPE_LABELS[u.unit_type] || u.unit_type;
      const leadersText =
        u.leaders.length > 0
          ? u.leaders
              .slice(0, 2)
              .map((l) => l.worker_name || 'Líder')
              .join(' · ') + (u.leaders.length > 2 ? ` (+${u.leaders.length - 2})` : '')
          : 'Sem líder atribuído';
      const sharedBadge = u.has_shared_leadership
        ? `<rect x="${p.x + p.width - 92}" y="${p.y + 12}" width="82" height="18" rx="9" fill="#eef4ff" stroke="#bcd2ff" />
           <text x="${p.x + p.width - 51}" y="${p.y + 24}" text-anchor="middle" font-size="9" font-weight="700" fill="#1a44f5">Co-Liderança</text>`
        : '';

      return `
        <g>
          <rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <path d="M ${p.x + 12} ${p.y} L ${p.x + p.width - 12} ${p.y} Q ${p.x + p.width} ${p.y} ${p.x + p.width} ${p.y + 6} L ${p.x + p.width} ${p.y + 6} L ${p.x} ${p.y + 6} Q ${p.x} ${p.y} ${p.x + 12} ${p.y} Z" fill="${accent}" />
          <text x="${p.x + 12}" y="${p.y + 25}" font-size="10" font-weight="700" fill="#64748b">${escapeXml(typeLabel.toUpperCase())}</text>
          ${sharedBadge}
          <text x="${p.x + 12}" y="${p.y + 46}" font-size="13.5" font-weight="800" fill="#0f172a">${escapeXml(truncateText(u.name, 28))}</text>
          <text x="${p.x + 12}" y="${p.y + 67}" font-size="11" font-weight="600" fill="#334155">Líder: ${escapeXml(truncateText(leadersText, 30))}</text>
          <line x1="${p.x + 12}" y1="${p.y + 80}" x2="${p.x + p.width - 12}" y2="${p.y + 80}" stroke="#f1f5f9" stroke-width="1" />
          <text x="${p.x + 12}" y="${p.y + 98}" font-size="10.5" font-weight="600" fill="#475569">Diretos: ${u.direct_member_count}  ·  Total área: ${u.total_headcount}</text>
        </g>
      `;
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" style="font-family: Inter, system-ui, -apple-system, sans-serif;">
  <rect width="100%" height="100%" fill="#f8fafc" />
  <rect x="0" y="0" width="${totalWidth}" height="52" fill="#0c1222" />
  <text x="24" y="24" font-size="15" font-weight="800" fill="#ffffff">Organograma Corporativo — ${escapeXml(companyLabel)}</text>
  <text x="24" y="41" font-size="10.5" font-weight="500" fill="#94a3b8">coupleRH Enterprise · DHO &amp; Liderança Compartilhada · Emitido em ${dateStr}</text>
  ${connectorsSvg}
  ${cardsSvg}
</svg>`;

  return { svg, width: totalWidth, height: totalHeight };
}

async function svgToPngDataUrl(svg: string, width: number, height: number, scale = 2): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(4800, Math.round(width * scale));
        canvas.height = Math.min(3600, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Contexto gráfico indisponível.'));
          return;
        }
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function expandMembersIntoTree(nodes: OrgTreeNode[]): OrgTreeNode[] {
  return nodes.map((node) => {
    const leaderIds = new Set(node.leaders.map((l) => l.worker_id));
    const memberLeafNodes: OrgTreeNode[] = (node.members || [])
      .filter((m) => !leaderIds.has(m.worker_id))
      .map((m) => ({
        ...node,
        id: `member-${m.id}`,
        parent_unit_id: node.id,
        name: m.worker_name || 'Colaborador',
        code: m.is_primary_unit ? 'LIDERADO' : 'MATRICIAL',
        description: m.role_label || m.position_title || null,
        unit_type: 'TEAM',
        leaders: [
          {
            id: `role-${m.id}`,
            org_unit_id: node.id,
            worker_id: m.worker_id,
            leadership_type: 'PRIMARY',
            can_approve_vacations: false,
            can_approve_time_adjustments: false,
            can_view_time_bank: false,
            valid_from: m.joined_at,
            valid_until: null,
            worker_name: m.role_label || m.position_title || 'Colaborador',
          },
        ],
        active_leaders_count: 0,
        has_shared_leadership: false,
        members: [],
        direct_member_count: 1,
        total_headcount: 1,
        children: [],
      }));

    return {
      ...node,
      children: [...memberLeafNodes, ...expandMembersIntoTree(node.children || [])],
    };
  });
}

export async function exportOrgChartAsPng(
  roots: OrgTreeNode[],
  companyLabel: string,
  includeMembers = true
): Promise<void> {
  const visualRoots = includeMembers ? expandMembersIntoTree(roots) : roots;
  const { svg, width, height } = buildOrgChartSvg(visualRoots, companyLabel);
  const pngUrl = await svgToPngDataUrl(svg, width, height, 2);
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = `organograma-couplerh-${new Date().toISOString().slice(0, 10)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function flattenForTable(nodes: OrgTreeNode[], depth = 0, out: Array<{ node: OrgTreeNode; depth: number }> = []) {
  for (const n of nodes) {
    out.push({ node: n, depth });
    if (n.children && n.children.length > 0) flattenForTable(n.children, depth + 1, out);
  }
  return out;
}

export async function exportOrgChartAsPdf(
  roots: OrgTreeNode[],
  companyLabel: string,
  includeMembers = true
): Promise<void> {
  const visualRoots = includeMembers ? expandMembersIntoTree(roots) : roots;
  const { svg, width, height } = buildOrgChartSvg(visualRoots, companyLabel);
  const pngUrl = await svgToPngDataUrl(svg, width, height, 2);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;

  // Página 1: Diagrama Visual do Organograma
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;
  const ratio = Math.min(maxW / width, maxH / height);
  const drawW = width * ratio;
  const drawH = height * ratio;
  const offsetX = (pageW - drawW) / 2;
  const offsetY = (pageH - drawH) / 2;

  doc.addImage(pngUrl, 'PNG', offsetX, offsetY, drawW, drawH);

  // Página 2: Tabela Estruturada de Governança e Liderança Compartilhada
  doc.addPage('a4', 'landscape');
  doc.setFillColor(12, 18, 34);
  doc.rect(0, 0, pageW, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text(`Estrutura Organizacional & Liderança — ${companyLabel}`, 12, 11.5);

  const flatRows = flattenForTable(roots).map(({ node, depth }) => {
    const indent = depth > 0 ? `${'  '.repeat(depth)}↳ ` : '';
    const leadersDesc =
      node.leaders.length > 0
        ? node.leaders
            .map((l) => `${l.worker_name || 'Líder'} (${LEADERSHIP_TYPE_LABELS[l.leadership_type]})`)
            .join('; ')
        : '—';
    return [
      `${indent}${node.name}${node.code ? ` [${node.code}]` : ''}`,
      UNIT_TYPE_LABELS[node.unit_type] || node.unit_type,
      leadersDesc,
      APPROVAL_POLICY_LABELS[node.approval_policy] || node.approval_policy,
      `${node.direct_member_count} / ${node.total_headcount}`,
    ];
  });

  autoTable(doc, {
    startY: 24,
    head: [['Unidade / Área', 'Tipo', 'Liderança (Titular / Co-Líder / Interino)', 'Política de Aprovação', 'Membros / Total']],
    body: flatRows,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [26, 68, 245], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 34 },
      2: { cellWidth: 108 },
      3: { cellWidth: 44 },
      4: { cellWidth: 26, halign: 'center' },
    },
  });

  doc.save(`organograma-couplerh-${new Date().toISOString().slice(0, 10)}.pdf`);
}
