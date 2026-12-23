// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import UnsortedExpensesCard from "./UnsortedExpensesCard";

const db = vi.hoisted(() => ({
  lesen: { data: [] as unknown[], error: null as { message: string } | null },
  geschrieben: { data: [{ transaction_id: "T1" }] as unknown[], error: null },
  filter: [] as unknown[][],
  update: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => {
        const abfrage = {
          eq: (...args: unknown[]) => (db.filter.push(args), abfrage),
          or: (...args: unknown[]) => (db.filter.push(args), abfrage),
          order: async () => db.lesen,
        };
        return abfrage;
      },
      update: (werte: unknown) => ({
        eq: (spalte: string, id: string) => {
          db.update(werte, spalte, id);
          return { select: async () => db.geschrieben };
        },
      }),
    }),
  },
}));
const meldung = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: meldung }));

const zeile = (nummer: number) => ({
  transaction_id: `T${nummer}`,
  date: "2026-12-02",
  amount: -10 * nummer,
  reference: `Payee ${nummer}`,
  receipt_url: null,
});

const zeigen = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UnsortedExpensesCard />
    </QueryClientProvider>,
  );

const zweckSpeichern = async (text: string) => {
  fireEvent.click(await screen.findByRole("button", { name: /Sort Payee 1,/ }));
  fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
};

beforeEach(() => {
  db.lesen = { data: [zeile(1)], error: null };
  db.geschrieben = { data: [{ transaction_id: "T1" }], error: null };
  db.filter = [];
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("UnsortedExpensesCard", () => {
  it("fragt nur Ausgaben der Art sonstiges ohne Zweck ab", async () => {
    zeigen();
    await screen.findByText("1 expense to sort");
    expect(db.filter).toEqual([["kategorie", "ausgabe"], ["ausgabeart", "sonstiges"], ["zweck.is.null,zweck.eq."]]);
  });

  it("bleibt unsichtbar, wenn nichts offen ist", async () => {
    db.lesen = { data: [], error: null };
    const { container } = zeigen();
    await waitFor(() => expect(db.filter).toHaveLength(3));
    expect(container.textContent).toBe("");
  });

  it("zeigt einen Ladefehler statt nichts", async () => {
    db.lesen = { data: null, error: { message: "permission denied" } };
    zeigen();
    expect(await screen.findByText("permission denied")).toBeTruthy();
  });

  it("zeigt drei Zeilen und auf Wunsch alle", async () => {
    db.lesen = { data: [1, 2, 3, 4].map(zeile), error: null };
    zeigen();
    await screen.findByText("4 expenses to sort");
    expect(screen.queryByText("Payee 4")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getByText("Payee 4")).toBeTruthy();
  });

  it("speichert Art und Zweck an der Buchung, ohne einen Beleg anzufassen", async () => {
    zeigen();
    await zweckSpeichern("  Flight to Entebbe ");
    await waitFor(() => expect(meldung.success).toHaveBeenCalled());
    expect(db.update).toHaveBeenCalledWith(
      { ausgabeart: "sonstiges", zweck: "Flight to Entebbe" },
      "transaction_id",
      "T1",
    );
  });

  it("speichert nicht ohne Zweck", async () => {
    zeigen();
    fireEvent.click(await screen.findByRole("button", { name: /Sort Payee 1,/ }));
    fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: "   " } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("meldet einen Fehler, wenn keine Zeile geaendert wurde", async () => {
    db.geschrieben = { data: [], error: null };
    zeigen();
    await zweckSpeichern("Flight");
    await waitFor(() => expect(meldung.error).toHaveBeenCalledWith(expect.stringContaining("Nothing was saved")));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
