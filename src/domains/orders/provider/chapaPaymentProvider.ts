import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentProvider,
  VerifyPaymentResult,
} from "./paymentProvider.types";

const CHAPA_BASE_URL = "https://api.chapa.co/v1";
const DEFAULT_TIMEOUT_MS = 10_000;

interface ChapaInitResponse {
  status?: unknown;
  message?: unknown;
  data?: {
    checkout_url?: unknown;
  };
}

interface ChapaVerifyResponse {
  status?: unknown;
  message?: unknown;
  data?: {
    status?: unknown;
    reference?: unknown;
    tx_ref?: unknown;
  };
}

export interface ChapaPaymentProviderOptions {
  secretKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Chapa v1 hosted-checkout adapter using documented official endpoints:
 * - POST /v1/transaction/initialize
 * - GET  /v1/transaction/verify/:tx_ref
 *
 * A browser redirect alone never confirms payment — confirmation strictly
 * requires server-side verification returning `data.status === "success"`.
 */
export class ChapaPaymentProvider implements PaymentProvider {
  readonly providerName = "chapa";
  readonly isConfigured = true;

  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: ChapaPaymentProviderOptions) {
    this.secretKey = options.secretKey.trim();
    this.baseUrl = (options.baseUrl ?? CHAPA_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private async requestJson<T>(
    url: string,
    init: RequestInit,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Chapa timeout")), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          Accept: "application/json",
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...(init.headers ?? {}),
        },
        signal: controller.signal,
      });

      const body = (await response.json()) as T & { message?: unknown };
      if (!response.ok) {
        const msg =
          typeof body?.message === "string"
            ? body.message
            : `Chapa returned HTTP ${response.status}.`;
        throw new ApplicationError(msg, {
          statusCode: 502,
          code: "PAYMENT_PROVIDER_ERROR",
        });
      }
      return body;
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw new ApplicationError("Unable to reach Chapa payment provider.", {
        statusCode: 502,
        code: "PAYMENT_PROVIDER_ERROR",
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const payload: Record<string, string> = {
      amount: input.amount,
      currency: input.currency,
      tx_ref: input.txRef,
    };
    if (input.customerEmail) payload.email = input.customerEmail;
    if (input.returnUrl) payload.return_url = input.returnUrl;

    const json = await this.requestJson<ChapaInitResponse>(
      `${this.baseUrl}/transaction/initialize`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );

    const checkoutUrl =
      typeof json.data?.checkout_url === "string" && json.data.checkout_url.trim().length > 0
        ? json.data.checkout_url.trim()
        : null;

    if (!checkoutUrl) {
      throw new ApplicationError("Chapa did not return a hosted checkout URL.", {
        statusCode: 502,
        code: "PAYMENT_PROVIDER_ERROR",
      });
    }

    return {
      checkoutUrl,
      providerReference: input.txRef,
    };
  }

  async verifyPayment(txRef: string): Promise<VerifyPaymentResult> {
    const json = await this.requestJson<ChapaVerifyResponse>(
      `${this.baseUrl}/transaction/verify/${encodeURIComponent(txRef.trim())}`,
      { method: "GET" },
    );

    const rawStatus =
      typeof json.data?.status === "string" ? json.data.status.toLowerCase() : "pending";
    const providerReference =
      typeof json.data?.reference === "string"
        ? json.data.reference
        : typeof json.data?.tx_ref === "string"
          ? json.data.tx_ref
          : null;

    if (rawStatus === "success") {
      return { status: "confirmed", providerReference, failureReason: null };
    }
    if (rawStatus === "failed" || rawStatus === "reversed") {
      return {
        status: "failed",
        providerReference,
        failureReason:
          typeof json.message === "string" ? json.message : "Payment failed.",
      };
    }
    return { status: "pending", providerReference, failureReason: null };
  }
}
