// ─── Payments Module Types ────────────────────────────────────────────

export type PaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REFUNDED';

export interface Payment {
  id: string;
  orderId: string;
  mpPaymentId: string | null;
  status: PaymentStatus;
  amount: number;
  mpStatus: string | null;
  receiptUrl: string | null;
  createdAt: string;
}

export interface CreatePreferenceRequest {
  orderId: string;
  items: CheckoutItem[];
}

export interface CheckoutItem {
  title: string;
  quantity: number;
  unit_price: number;
}

export interface CreatePreferenceResponse {
  preferenceId: string;
  initPoint: string;
}

export interface MpWebhookPayload {
  type: string;
  action: string;
  data: {
    id: string;
  };
}
