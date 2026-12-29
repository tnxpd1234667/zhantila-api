import type {
  OrderStatus,
  PaymentStatus,
} from "../../../Infrastructure/postgres-sequelize/models/Orders";

export interface OrderItemDto {
  id: string;
  listing_id: string | null;
  listing_title_snapshot: string;
  quantity: number;
  unit_price_snapshot: string;
  applied_tier_min_quantity: number | null;
  line_total: string;
}

export interface PaymentAttemptDto {
  id: string;
  provider: string;
  tx_ref: string;
  provider_reference: string | null;
  amount: string;
  currency: string;
  status: PaymentStatus;
  checkout_url: string | null;
  failure_reason: string | null;
  verified_at: Date | null;
  created_at: Date;
}

export interface OrderDto {
  id: string;
  buyer_id: string;
  shop_id: string;
  shop_name: string | null;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  currency: string;
  subtotal_amount: string;
  total_amount: string;
  notes: string | null;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  items: OrderItemDto[];
  payment_attempts: PaymentAttemptDto[];
  created_at: Date;
  updated_at: Date;
}
