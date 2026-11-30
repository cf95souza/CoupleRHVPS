import { createContext, useContext, useState, useEffect } from "react";
import type { ReactNode } from "react";
import { apiClient } from "../lib/apiClient";
import { useAuth } from "./AuthContext";

export interface Company {
  id: string;
  corporate_name: string;
  trade_name: string | null;
  cnpj: string;
}

interface CompanyContextType {
  companies: Company[];
  selectedCompanyId: string | null;
  selectedCompany: Company | null;
  setSelectedCompanyId: (id: string | null) => void;
  loading: boolean;
  hasAssignedCompany: boolean;
  refreshCompanies: () => Promise<void>;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyIdState] = useState<string | null>(() => {
    return localStorage.getItem("@coupleRH:selectedCompanyId") || null;
  });
  const [loading, setLoading] = useState(true);

  const fetchCompanies = async () => {
    if (!user) {
      setCompanies([]);
      setSelectedCompanyIdState(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      let data: Company[] = [];

      try {
        // 1. Tenta buscar as empresas autorizadas para o usuário logado
        const res = await apiClient.get<{ success: boolean; data: Company[] }>('/api/v1/users/me/companies');
        if (res && Array.isArray(res.data)) {
          data = res.data;
        }
      } catch {
        // Fallback: endpoint geral de empresas se o usuário for admin
        try {
          const resFallback = await apiClient.get<{ success: boolean; data: Company[] }>('/api/v1/org/companies');
          if (resFallback && Array.isArray(resFallback.data)) {
            data = resFallback.data;
          }
        } catch {
          data = [];
        }
      }

      setCompanies(data);

      if (data.length > 0) {
        const exists = data.find((c) => c.id === selectedCompanyId);
        if (!selectedCompanyId || !exists) {
          setSelectedCompanyId(data[0].id);
        }
      } else {
        setSelectedCompanyId(null);
      }
    } catch (error) {
      console.error("Erro ao carregar empresas para o contexto:", error);
      setCompanies([]);
      setSelectedCompanyId(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies();
  }, [user]);

  const setSelectedCompanyId = (id: string | null) => {
    setSelectedCompanyIdState(id);
    if (id) {
      localStorage.setItem("@coupleRH:selectedCompanyId", id);
    } else {
      localStorage.removeItem("@coupleRH:selectedCompanyId");
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId) || null;
  const isSuperAdmin = user?.role === 'ADMIN';
  const hasAssignedCompany = isSuperAdmin || companies.length > 0;

  return (
    <CompanyContext.Provider
      value={{
        companies,
        selectedCompanyId,
        selectedCompany,
        setSelectedCompanyId,
        loading,
        hasAssignedCompany,
        refreshCompanies: fetchCompanies,
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompany() {
  const context = useContext(CompanyContext);
  if (!context) {
    throw new Error("useCompany deve ser usado dentro de um CompanyProvider");
  }
  return context;
}
