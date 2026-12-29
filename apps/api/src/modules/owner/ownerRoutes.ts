import { FastifyPluginAsync } from 'fastify';
import { addMoney, round2, sumMoney } from '@couplerh/payroll-core';
import { authenticate, requirePermission } from '../auth/authMiddleware.js';

/**
 * Portal do Dono (/api/v1/owner/*)
 * Contrato arquitetural: APENAS rotas GET de leitura, visualização e preparação de downloads.
 * Nenhuma mutação (POST/PUT/PATCH/DELETE) é exposta neste módulo.
 * Todas as consultas respeitam integralmente PostgreSQL RLS + can_access_company/can_access_contract.
 */
export const ownerRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requirePermission('view_owner_portal'));

  /**
   * GET /api/v1/owner/overview
   * Resumo executivo para o dono: empresas autorizadas, competências, totais de folha,
   * guias a pagar (DARF Previdenciário, DARF IRRF, FGTS Digital) e quadro resumido de headcount.
   */
  app.get('/overview', async (request, reply) => {
    if (!request.withContext || !request.user?.tenant_id) {
      return reply.status(500).send({ success: false, error: 'Contexto não inicializado.' });
    }

    const tenantId = request.user.tenant_id;
    const query = (request.query || {}) as { companyId?: string; periodId?: string };
    const companyFilter = query.companyId && query.companyId !== 'ALL' ? query.companyId : null;
    const requestedPeriodId = query.periodId || null;

    try {
      const result = await request.withContext(async (client) => {
        // 1. Empresas acessíveis conforme escopo do usuário (ALL ou RESTRICTED)
        const { rows: companies } = await client.query(
          `SELECT id, corporate_name, trade_name, cnpj, tax_regime, status, allow_portal_time_punch
           FROM public.companies
           WHERE tenant_id = $1::uuid
             AND deleted_at IS NULL
             AND public.can_access_company($1::uuid, id)
           ORDER BY corporate_name ASC;`,
          [tenantId]
        );

        const authorizedCompanyIds = companies.map((c: any) => c.id);
        if (companyFilter && !authorizedCompanyIds.includes(companyFilter)) {
          return {
            companies,
            periods: [],
            selectedPeriod: null,
            payrollSummary: null,
            taxGuides: null,
            headcount: { total: 0, active: 0, vacation: 0, leave: 0, inactive: 0, monthlyPayrollBase: 0 },
            companyBreakdown: [],
          };
        }

        // 2. Competências (folhas) disponíveis no escopo selecionado
        const { rows: periods } = await client.query(
          `SELECT pp.id, pp.company_id, COALESCE(co.trade_name, co.corporate_name) AS company_name,
                  co.corporate_name AS company_corporate_name, co.cnpj AS company_cnpj,
                  pp.year, pp.month, pp.type, pp.status, pp.payment_date, pp.competence_date,
                  pp.closed_at
           FROM public.payroll_periods pp
           JOIN public.companies co ON co.id = pp.company_id
           WHERE pp.tenant_id = $1::uuid
             AND public.can_access_company($1::uuid, pp.company_id)
             AND ($2::uuid IS NULL OR pp.company_id = $2::uuid)
           ORDER BY pp.year DESC, pp.month DESC, pp.competence_date DESC, pp.created_at DESC
           LIMIT 60;`,
          [tenantId, companyFilter]
        );

        const selectedPeriod =
          (requestedPeriodId && periods.find((p: any) => p.id === requestedPeriodId)) ||
          periods.find((p: any) => ['CLOSED', 'CALCULATED', 'OPEN'].includes(p.status)) ||
          periods[0] ||
          null;

        // 3. Quadro de colaboradores (headcount) sob escopo de empresa
        const { rows: contractsRows } = await client.query(
          `SELECT c.id, c.company_id, c.status, COALESCE(c.base_salary, 0) AS base_salary,
                  EXISTS (
                    SELECT 1 FROM public.vacation_schedules vs
                    WHERE vs.contract_id = c.id
                      AND vs.status IN ('APPROVED', 'PAID', 'IN_PROGRESS')
                      AND CURRENT_DATE BETWEEN vs.start_date AND vs.end_date
                  ) AS on_vacation_today,
                  EXISTS (
                    SELECT 1 FROM public.leaves lv
                    WHERE lv.contract_id = c.id
                      AND lv.status IN ('ACTIVE', 'APPROVED')
                      AND CURRENT_DATE >= lv.start_date
                      AND (lv.end_date IS NULL OR CURRENT_DATE <= lv.end_date)
                  ) AS on_leave_today
           FROM public.contracts c
           WHERE c.tenant_id = $1::uuid
             AND c.deleted_at IS NULL
             AND public.can_access_company($1::uuid, c.company_id)
             AND public.can_access_contract($1::uuid, c.id)
             AND ($2::uuid IS NULL OR c.company_id = $2::uuid);`,
          [tenantId, companyFilter]
        );

        const activeRows = contractsRows.filter((r: any) => r.status === 'ACTIVE');
        const vacationCount = activeRows.filter((r: any) => r.on_vacation_today).length;
        const leaveCount = activeRows.filter((r: any) => !r.on_vacation_today && r.on_leave_today).length;
        const inactiveCount = contractsRows.filter((r: any) => r.status !== 'ACTIVE').length;
        const monthlyPayrollBase = sumMoney(activeRows.map((r: any) => Number(r.base_salary || 0)));

        // Breakdown por empresa para visão consolidada
        const companyMap = new Map<string, any>();
        for (const comp of companies) {
          if (companyFilter && comp.id !== companyFilter) continue;
          companyMap.set(comp.id, {
            companyId: comp.id,
            companyName: comp.trade_name || comp.corporate_name,
            cnpj: comp.cnpj,
            taxRegime: comp.tax_regime,
            activeEmployees: 0,
            monthlyBaseSalary: 0,
          });
        }
        for (const r of activeRows) {
          const entry = companyMap.get(r.company_id);
          if (entry) {
            entry.activeEmployees += 1;
            entry.monthlyBaseSalary = addMoney(entry.monthlyBaseSalary, Number(r.base_salary || 0));
          }
        }

        // 4. Apuração da Folha & Guias a Pagar para a competência selecionada
        let payrollSummary: any = null;
        let taxGuides: any = null;

        if (selectedPeriod) {
          const { rows: payslips } = await client.query(
            `SELECT ps.id, ps.contract_id, ps.total_earnings, ps.total_deductions, ps.net_salary,
                    ps.base_inss, ps.base_fgts, ps.base_irrf, ps.fgts_month
             FROM public.payslips ps
             WHERE ps.tenant_id = $1::uuid
               AND ps.payroll_period_id = $2::uuid
               AND public.can_access_contract($1::uuid, ps.contract_id);`,
            [tenantId, selectedPeriod.id]
          );

          const payslipIds = payslips.map((p: any) => p.id);
          let inssEmpregados = 0;
          let irrfEmpregados = 0;

          if (payslipIds.length > 0) {
            const { rows: taxItems } = await client.query(
              `SELECT rubric_code, amount
               FROM public.payslip_items
               WHERE payslip_id = ANY($1::uuid[])
                 AND rubric_code IN ('901', '902');`,
              [payslipIds]
            );
            for (const it of taxItems) {
              if (it.rubric_code === '901') inssEmpregados = addMoney(inssEmpregados, Number(it.amount || 0));
              if (it.rubric_code === '902') irrfEmpregados = addMoney(irrfEmpregados, Number(it.amount || 0));
            }
          }

          const { rows: taxRows } = await client.query(
            `SELECT * FROM public.payroll_company_taxes
             WHERE tenant_id = $1::uuid AND payroll_period_id = $2::uuid
             LIMIT 1;`,
            [tenantId, selectedPeriod.id]
          );
          const companyTax = taxRows[0] || null;

          const totalEarnings = sumMoney(payslips.map((p: any) => Number(p.total_earnings || 0)));
          const totalDeductions = sumMoney(payslips.map((p: any) => Number(p.total_deductions || 0)));
          const totalNet = sumMoney(payslips.map((p: any) => Number(p.net_salary || 0)));
          const totalBaseInss = sumMoney(payslips.map((p: any) => Number(p.base_inss || 0)));
          const totalBaseFgts = sumMoney(payslips.map((p: any) => Number(p.base_fgts || 0)));
          const totalBaseIrrf = sumMoney(payslips.map((p: any) => Number(p.base_irrf || 0)));
          const totalFgtsDigital = sumMoney(payslips.map((p: any) => Number(p.fgts_month || 0)));

          const inssPatronal = Number(companyTax?.inss_patronal || 0);
          const inssPatronalProLabore = Number(companyTax?.inss_patronal_pro_labore || 0);
          const ratAmount = Number(companyTax?.rat_amount || 0);
          const ratSpecialRetirementAmount = Number(companyTax?.rat_special_retirement_amount || 0);
          const terceirosAmount = Number(companyTax?.other_entities_amount || 0);
          const maternityDeduction = Number(companyTax?.maternity_deduction || 0);
          const familySalaryDeduction = Number(companyTax?.family_salary_deduction || 0);
          const totalDarfPrevidenciarioBruto = sumMoney([
            inssEmpregados,
            inssPatronal,
            inssPatronalProLabore,
            ratAmount,
            ratSpecialRetirementAmount,
            terceirosAmount,
          ]);
          const totalDarfPrevidenciario =
            companyTax?.net_inss_due !== undefined && companyTax?.net_inss_due !== null
              ? Number(companyTax.net_inss_due)
              : Math.max(0, round2(totalDarfPrevidenciarioBruto - maternityDeduction - familySalaryDeduction));

          const totalDarfIrrf = round2(irrfEmpregados);
          const totalGuidesDue = sumMoney([totalDarfPrevidenciario, totalDarfIrrf, totalFgtsDigital]);
          const totalOwnerDisbursement = sumMoney([totalNet, totalGuidesDue]);

          payrollSummary = {
            periodId: selectedPeriod.id,
            payslipsCount: payslips.length,
            totalEarnings: round2(totalEarnings),
            totalDeductions: round2(totalDeductions),
            totalNet: round2(totalNet),
            totalFgts: round2(totalFgtsDigital),
            totalEmployerCharges: round2(sumMoney([inssPatronal, inssPatronalProLabore, ratAmount, ratSpecialRetirementAmount, terceirosAmount])),
            totalOwnerDisbursement: round2(totalOwnerDisbursement),
          };

          taxGuides = {
            periodId: selectedPeriod.id,
            companyId: selectedPeriod.company_id,
            companyName: selectedPeriod.company_name,
            companyCnpj: selectedPeriod.company_cnpj,
            year: selectedPeriod.year,
            month: selectedPeriod.month,
            type: selectedPeriod.type,
            status: selectedPeriod.status,
            paymentDate: selectedPeriod.payment_date,
            totalBaseInss: round2(totalBaseInss),
            totalBaseFgts: round2(totalBaseFgts),
            totalBaseIrrf: round2(totalBaseIrrf),
            inssEmpregados: round2(inssEmpregados),
            irrfEmpregados: round2(irrfEmpregados),
            inssPatronal: round2(inssPatronal),
            inssPatronalProLabore: round2(inssPatronalProLabore),
            ratAmount: round2(ratAmount),
            ratSpecialRetirementAmount: round2(ratSpecialRetirementAmount),
            terceirosAmount: round2(terceirosAmount),
            maternityDeduction: round2(maternityDeduction),
            familySalaryDeduction: round2(familySalaryDeduction),
            cprbReductionRatio: Number(companyTax?.cprb_reduction_ratio || 0),
            cprbEffectiveCppRate:
              companyTax?.cprb_effective_cpp_rate !== undefined && companyTax?.cprb_effective_cpp_rate !== null
                ? Number(companyTax.cprb_effective_cpp_rate)
                : 20,
            totalDarfPrevidenciarioBruto: round2(totalDarfPrevidenciarioBruto),
            totalDarfPrevidenciario: round2(totalDarfPrevidenciario),
            totalDarfIrrf,
            totalFgtsDigital: round2(totalFgtsDigital),
            totalGuidesDue: round2(totalGuidesDue),
          };
        }

        return {
          companies,
          periods,
          selectedPeriod,
          payrollSummary,
          taxGuides,
          headcount: {
            total: contractsRows.length,
            active: activeRows.length,
            vacation: vacationCount,
            leave: leaveCount,
            inactive: inactiveCount,
            monthlyPayrollBase: round2(monthlyPayrollBase),
          },
          companyBreakdown: Array.from(companyMap.values()),
        };
      });

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      request.log.error(err, '[OWNER_PORTAL] Erro ao consultar overview do dono');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao carregar resumo executivo do Portal do Dono.',
      });
    }
  });

  /**
   * GET /api/v1/owner/payroll-details?periodId=...
   * Detalhamento completo de holerites, rubricas e dados bancários/PIX para visualização e download PDF.
   */
  app.get('/payroll-details', async (request, reply) => {
    if (!request.withContext || !request.user?.tenant_id) {
      return reply.status(500).send({ success: false, error: 'Contexto não inicializado.' });
    }

    const tenantId = request.user.tenant_id;
    const { periodId } = (request.query || {}) as { periodId?: string };

    if (!periodId) {
      return reply.status(400).send({ success: false, error: 'Parâmetro periodId é obrigatório.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const { rows: periodRows } = await client.query(
          `SELECT pp.id, pp.company_id, pp.year, pp.month, pp.type, pp.status, pp.payment_date,
                  co.corporate_name AS company_corporate_name,
                  COALESCE(co.trade_name, co.corporate_name) AS company_name,
                  co.cnpj AS company_cnpj
           FROM public.payroll_periods pp
           JOIN public.companies co ON co.id = pp.company_id
           WHERE pp.id = $1::uuid
             AND pp.tenant_id = $2::uuid
             AND public.can_access_company($2::uuid, pp.company_id)
           LIMIT 1;`,
          [periodId, tenantId]
        );

        if (periodRows.length === 0) return null;
        const period = periodRows[0];

        const { rows: payslips } = await client.query(
          `SELECT ps.id, ps.contract_id, ps.worker_id, ps.status,
                  ps.gross_salary, ps.total_earnings, ps.total_deductions, ps.net_salary,
                  ps.base_inss, ps.base_irrf, ps.base_fgts, ps.fgts_month,
                  c.registration_number, c.admission_date, c.base_salary, c.status AS contract_status,
                  w.full_name AS worker_name, w.cpf AS worker_cpf, COALESCE(w.pis_pasep, w.pis) AS worker_pis,
                  w.bank_name, w.bank_code, w.bank_agency, w.bank_account, w.bank_account_type,
                  w.pix_key_type, w.pix_key,
                  pos.title AS position_title,
                  dept.name AS department_name,
                  cc.name AS cost_center_name,
                  ct.name AS contract_type_name
           FROM public.payslips ps
           JOIN public.contracts c ON c.id = ps.contract_id
           JOIN public.workers w ON w.id = ps.worker_id
           LEFT JOIN public.positions pos ON pos.id = c.position_id
           LEFT JOIN public.departments dept ON dept.id = c.department_id
           LEFT JOIN public.cost_centers cc ON cc.id = c.cost_center_id
           LEFT JOIN public.contract_types ct ON ct.id = c.contract_type_id
           WHERE ps.tenant_id = $1::uuid
             AND ps.payroll_period_id = $2::uuid
             AND public.can_access_contract($1::uuid, ps.contract_id)
           ORDER BY w.full_name ASC;`,
          [tenantId, periodId]
        );

        const payslipIds = payslips.map((p: any) => p.id);
        const itemsByPayslip = new Map<string, any[]>();

        if (payslipIds.length > 0) {
          const { rows: items } = await client.query(
            `SELECT id, payslip_id, rubric_code, rubric_name, type, reference, amount
             FROM public.payslip_items
             WHERE payslip_id = ANY($1::uuid[])
             ORDER BY type ASC, rubric_code ASC;`,
            [payslipIds]
          );
          for (const item of items) {
            const list = itemsByPayslip.get(item.payslip_id) || [];
            list.push({
              id: item.id,
              code: item.rubric_code,
              name: item.rubric_name,
              type: item.type,
              reference: item.reference,
              amount: Number(item.amount || 0),
            });
            itemsByPayslip.set(item.payslip_id, list);
          }
        }

        const enriched = payslips.map((p: any) => ({
          id: p.id,
          contractId: p.contract_id,
          workerId: p.worker_id,
          workerName: p.worker_name,
          cpf: p.worker_cpf,
          pis: p.worker_pis,
          registrationNumber: p.registration_number,
          admissionDate: p.admission_date,
          contractStatus: p.contract_status,
          contractTypeName: p.contract_type_name || 'CLT',
          positionTitle: p.position_title || 'Não informado',
          departmentName: p.department_name || 'Geral',
          costCenterName: p.cost_center_name || 'Geral',
          baseSalary: Number(p.base_salary || 0),
          totalEarnings: Number(p.total_earnings || 0),
          totalDeductions: Number(p.total_deductions || 0),
          netSalary: Number(p.net_salary || 0),
          baseInss: Number(p.base_inss || 0),
          baseIrrf: Number(p.base_irrf || 0),
          baseFgts: Number(p.base_fgts || 0),
          fgtsMonth: Number(p.fgts_month || 0),
          bankName: p.bank_name || p.bank_code || null,
          bankAgency: p.bank_agency || null,
          bankAccount: p.bank_account || null,
          bankAccountType: p.bank_account_type || null,
          pixKeyType: p.pix_key_type || null,
          pixKey: p.pix_key || null,
          status: p.status,
          items: itemsByPayslip.get(p.id) || [],
        }));

        return { period, payslips: enriched };
      });

      if (!data) {
        return reply.status(404).send({
          success: false,
          error: 'Competência não encontrada ou fora do seu escopo de empresas.',
        });
      }

      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[OWNER_PORTAL] Erro ao consultar detalhes da folha');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao carregar holerites da competência.',
      });
    }
  });

  /**
   * GET /api/v1/owner/employees?companyId=...&status=...
   * Quadro resumido de colaboradores (somente leitura) nas empresas do dono.
   */
  app.get('/employees', async (request, reply) => {
    if (!request.withContext || !request.user?.tenant_id) {
      return reply.status(500).send({ success: false, error: 'Contexto não inicializado.' });
    }

    const tenantId = request.user.tenant_id;
    const query = (request.query || {}) as { companyId?: string; status?: string };
    const companyFilter = query.companyId && query.companyId !== 'ALL' ? query.companyId : null;
    const statusFilter = query.status && query.status !== 'ALL' ? query.status : null;

    try {
      const employees = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT c.id AS contract_id, c.worker_id, c.company_id,
                  COALESCE(co.trade_name, co.corporate_name) AS company_name,
                  co.cnpj AS company_cnpj,
                  w.full_name, w.cpf, w.email, w.mobile,
                  c.registration_number, c.admission_date, c.termination_date,
                  c.base_salary, c.salary_type, c.status,
                  pos.title AS position_title,
                  dept.name AS department_name,
                  ct.name AS contract_type_name,
                  EXISTS (
                    SELECT 1 FROM public.vacation_schedules vs
                    WHERE vs.contract_id = c.id
                      AND vs.status IN ('APPROVED', 'PAID', 'IN_PROGRESS')
                      AND CURRENT_DATE BETWEEN vs.start_date AND vs.end_date
                  ) AS on_vacation_today,
                  EXISTS (
                    SELECT 1 FROM public.leaves lv
                    WHERE lv.contract_id = c.id
                      AND lv.status IN ('ACTIVE', 'APPROVED')
                      AND CURRENT_DATE >= lv.start_date
                      AND (lv.end_date IS NULL OR CURRENT_DATE <= lv.end_date)
                  ) AS on_leave_today
           FROM public.contracts c
           JOIN public.workers w ON w.id = c.worker_id
           JOIN public.companies co ON co.id = c.company_id
           LEFT JOIN public.positions pos ON pos.id = c.position_id
           LEFT JOIN public.departments dept ON dept.id = c.department_id
           LEFT JOIN public.contract_types ct ON ct.id = c.contract_type_id
           WHERE c.tenant_id = $1::uuid
             AND c.deleted_at IS NULL
             AND public.can_access_company($1::uuid, c.company_id)
             AND public.can_access_contract($1::uuid, c.id)
             AND ($2::uuid IS NULL OR c.company_id = $2::uuid)
             AND ($3::text IS NULL OR c.status = $3::text)
           ORDER BY w.full_name ASC;`,
          [tenantId, companyFilter, statusFilter]
        );

        return rows.map((r: any) => ({
          contractId: r.contract_id,
          workerId: r.worker_id,
          companyId: r.company_id,
          companyName: r.company_name,
          companyCnpj: r.company_cnpj,
          fullName: r.full_name,
          cpf: r.cpf,
          email: r.email,
          mobile: r.mobile,
          registrationNumber: r.registration_number,
          admissionDate: r.admission_date,
          terminationDate: r.termination_date,
          baseSalary: Number(r.base_salary || 0),
          salaryType: r.salary_type,
          status: r.status,
          positionTitle: r.position_title || 'Não informado',
          departmentName: r.department_name || 'Geral',
          contractTypeName: r.contract_type_name || 'CLT',
          onVacationToday: Boolean(r.on_vacation_today),
          onLeaveToday: Boolean(r.on_leave_today),
        }));
      });

      return reply.send({ success: true, data: employees });
    } catch (err: any) {
      request.log.error(err, '[OWNER_PORTAL] Erro ao listar colaboradores do dono');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao listar colaboradores no Portal do Dono.',
      });
    }
  });
};
