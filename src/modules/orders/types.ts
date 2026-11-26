// ─── Orders Module Types ──────────────────────────────────────────────

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'DELIVERING'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  product?: {
    id: string;
    name: string;
    imageUrl: string | null;
    category: string | null;
  };
}

export interface Order {
  id: string;
  clientId: string;
  sellerId: string;
  status: OrderStatus;
  total: number;
  lat: number | null;
  lng: number | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  orderItems?: OrderItem[];
  payment?: {
    status: string;
    amount: number;
  } | null;
  client?: {
    id: string;
    name: string | null;
    phone: string | null;
  };
}

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  imageUrl: string | null;
  quantity: number;
}

export interface OrderLocation {
  lat: number;
  lng: number;
  address: string;
}

// Badge classes por estado (para usar en UI)
export const ORDER_STATUS_BADGE: Record<OrderStatus, string> = {
  PENDING:    'badge-order-pending',
  CONFIRMED:  'badge-order-confirmed',
  PREPARING:  'badge-order-preparing',
  DELIVERING: 'badge-order-delivering',
  DELIVERED:  'badge-order-delivered',
  CANCELLED:  'badge-order-cancelled',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING:    '⏳ Pendiente',
  CONFIRMED:  '✅ Confirmado',
  PREPARING:  '👨‍🍳 Preparando',
  DELIVERING: '🚚 En camino',
  DELIVERED:  '📦 Entregado',
  CANCELLED:  '❌ Cancelado',
};
