// ─── Analytics Module Types ───────────────────────────────────────────

export interface KpiCard {
  label: string;
  value: string | number;
  delta?: number; // % comparado con período anterior (positivo = sube)
  icon?: string;
}

export interface RevenueByMonth {
  month: string;       // "Ene", "Feb", ...
  revenue: number;
  orders: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  totalSold: number;
  revenue: number;
}

export interface DailyOrders {
  date: string;        // ISO date
  count: number;
  revenue: number;
}

export interface ProfitabilityReport {
  revenue: number;
  productCosts: number;
  fixedCosts: number;
  netProfit: number;
  margin: number;      // porcentaje
  period: {
    from: string;
    to: string;
  };
}

export interface FixedCost {
  id: string;
  concept: string;
  amount: number;
  month: number;
  year: number;
}
