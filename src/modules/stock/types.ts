// ─── Stock Module Types ───────────────────────────────────────────────

export type StockMovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface StockConfig {
  id: string;
  productId: string;
  currentStock: number;
  minStock: number;
  alertSent: boolean;
  lastMovement: string | null;
}

export interface StockMovement {
  id: string;
  stockConfigId: string;
  productId: string;
  type: StockMovementType;
  quantity: number;
  reason: string | null;
  userId: string | null;
  createdAt: string;
}

export interface StockWithProduct extends StockConfig {
  product: {
    id: string;
    name: string;
    category: string | null;
    imageUrl: string | null;
  };
  movements: StockMovement[];
}

export interface StockAlert {
  productId: string;
  productName: string;
  currentStock: number;
  minStock: number;
}
