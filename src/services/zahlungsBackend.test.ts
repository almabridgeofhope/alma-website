import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPABASE = "https://projekt.supabase.co";

function antwort(daten: unknown) {
  return new Response(JSON.stringify(daten), { status: 200 });
}

describe("Zahlungsanfragen an die Edge Functions", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_URL", SUPABASE);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { location: { origin: "https://seite.test" } });
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("legt die Stripe-Sitzung mit reinem JSON an, ohne zweiten Aufruf", async () => {
    fetchMock.mockResolvedValue(antwort({ ok: true, sessionId: "cs_1", url: "https://stripe.test" }));
    const { stripeService } = await import("./stripeService");

    await stripeService.createCheckoutSession({ amount: 25 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${SUPABASE}/functions/v1/stripe-checkout`);
    expect(init.headers).toEqual({ "Content-Type": "text/plain" });
    expect(JSON.parse(init.body)).toMatchObject({ amount: 2500, payment_method_types: ["card"] });
  });

  it("legt den PayPal-Plan mit reinem JSON an, ohne zweiten Aufruf", async () => {
    fetchMock.mockResolvedValue(antwort({ ok: true, plan_id: "P-1" }));
    const { paypalService } = await import("./paypalService");

    await paypalService.createSubscriptionPlan({ amount: 10 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${SUPABASE}/functions/v1/paypal-subscription`);
    expect(init.headers).toEqual({ "Content-Type": "text/plain" });
    expect(JSON.parse(init.body)).toMatchObject({ amount: 10, currency: "EUR" });
  });
});
