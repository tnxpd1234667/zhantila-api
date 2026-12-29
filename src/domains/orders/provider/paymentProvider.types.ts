import type { PaymentStatus } from "../../../Infrastructure/postgres-sequelize/models/Orders";
import { PaymentProviderUnavailableError } from "../errors/order.errors";

export interface InitiatePaymentInput {
  orderId: string;
  txRef: string;
  amount: string;
  currency: string;
  customerEmail?: string;
  returnUrl?: string;
}

export interface InitiatePaymentResult {
  checkoutUrl: string;
  providerReference: string | null;
}

export interface VerifyPaymentResult {
  status: PaymentStatus;
  providerReference: string | null;
  failureReason: string | null;
}

export interface PaymentProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verifyPayment(txRef: string): Promise<VerifyPaymentResult>;
}

/**
 * Safe default when `CHAPA_SECRET_KEY` is absent. Never fabricates payment success.
 */
export class UnconfiguredPaymentProvider implements PaymentProvider {
  readonly providerName = "chapa";
  readonly isConfigured = false;

  async initiatePayment(_input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    throw new PaymentProviderUnavailableError();
  }

  async verifyPayment(_txRef: string): Promise<VerifyPaymentResult> {
    throw new PaymentProviderUnavailableError();
  }
}
