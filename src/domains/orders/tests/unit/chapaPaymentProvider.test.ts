import { describe, expect, it, jest } from "@jest/globals";
import { ChapaPaymentProvider } from "../../provider/chapaPaymentProvider";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ChapaPaymentProvider (mocked official v1 responses)", () => {
  it("initializes hosted checkout and returns checkout_url", async () => {
    const fetchImpl = jest.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        status: "success",
        message: "Hosted Link",
        data: { checkout_url: "https://checkout.chapa.co/checkout/payment/test-123" },
      }),
    );
    const provider = new ChapaPaymentProvider({ secretKey: "CHASECK_TEST-xxx", fetchImpl });

    const res = await provider.initiatePayment({
      orderId: "order-1",
      txRef: "zht-order-1-abc",
      amount: "900.00",
      currency: "ETB",
      customerEmail: "buyer@example.com",
      returnUrl: "http://localhost:5173/orders/order-1",
    });

    expect(res.checkoutUrl).toBe("https://checkout.chapa.co/checkout/payment/test-123");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe("https://api.chapa.co/v1/transaction/initialize");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer CHASECK_TEST-xxx",
    );
  });

  it("maps verify statuses accurately (success -> confirmed, failed -> failed, pending -> pending)", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          status: "success",
          message: "Payment details",
          data: { status: "success", reference: "AP123456" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: "success",
          message: "Declined by bank",
          data: { status: "failed", reference: "AP123457" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: "success",
          message: "Pending",
          data: { status: "pending", tx_ref: "zht-pending" },
        }),
      );
    const provider = new ChapaPaymentProvider({ secretKey: "CHASECK_TEST-xxx", fetchImpl });

    expect(await provider.verifyPayment("zht-ok")).toMatchObject({
      status: "confirmed",
      providerReference: "AP123456",
    });
    expect(await provider.verifyPayment("zht-fail")).toMatchObject({
      status: "failed",
      failureReason: "Declined by bank",
    });
    expect(await provider.verifyPayment("zht-pending")).toMatchObject({
      status: "pending",
      providerReference: "zht-pending",
    });
  });

  it("throws 502 error when Chapa returns non-OK HTTP status", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ message: "Invalid API key" }, 401));
    const provider = new ChapaPaymentProvider({ secretKey: "bad-key", fetchImpl });

    await expect(provider.verifyPayment("zht-1")).rejects.toMatchObject({
      statusCode: 502,
      code: "PAYMENT_PROVIDER_ERROR",
    });
  });
});
