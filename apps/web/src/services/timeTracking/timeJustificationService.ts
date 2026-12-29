import { apiClient } from '../../lib/apiClient';

export type JustificationCategory = 'MANUAL_PUNCH' | 'ABONO' | 'BOTH';
export type JustificationAbonoMode = 'FULL_DAY' | 'PARTIAL' | 'JUSTIFICATION_ONLY';

export interface TimeJustificationRecord {
  id: string;
  tenant_id: string;
  company_id: string | null;
  company_trade_name?: string | null;
  company_name?: string | null;
  code: string | null;
  name: string;
  description: string | null;
  category: JustificationCategory;
  legal_basis: string | null;
  abono_mode: JustificationAbonoMode;
  requires_notes: boolean;
  requires_attachment: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UpsertTimeJustificationPayload {
  company_id?: string | null;
  code?: string | null;
  name: string;
  description?: string | null;
  category: JustificationCategory;
  legal_basis?: string | null;
  abono_mode: JustificationAbonoMode;
  requires_notes: boolean;
  requires_attachment: boolean;
  is_active: boolean;
  sort_order?: number;
}

export const TimeJustificationService = {
  async list(params?: {
    companyId?: string | null;
    category?: JustificationCategory | 'ALL';
    includeInactive?: boolean;
  }): Promise<TimeJustificationRecord[]> {
    const qs = new URLSearchParams();
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.includeInactive) qs.set('includeInactive', 'true');

    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: TimeJustificationRecord[] }>(
      `/api/v1/time-tracking/justifications${suffix}`
    );
    return Array.isArray(res?.data) ? res.data : [];
  },

  async create(payload: UpsertTimeJustificationPayload): Promise<TimeJustificationRecord> {
    const res = await apiClient.post<{ success: boolean; data: TimeJustificationRecord }>(
      '/api/v1/time-tracking/justifications',
      payload
    );
    return res.data;
  },

  async update(id: string, payload: Partial<UpsertTimeJustificationPayload>): Promise<TimeJustificationRecord> {
    const res = await apiClient.patch<{ success: boolean; data: TimeJustificationRecord }>(
      `/api/v1/time-tracking/justifications/${id}`,
      payload
    );
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/time-tracking/justifications/${id}`);
  },
};
