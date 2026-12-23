// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminBookings from "./AdminBookings";

const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]>, rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        order: () => query,
        range: async () => ({ data: db.tables[table] ?? [], error: null }),
      };
      return query;
    },
    rpc: db.rpc,
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const booking = (patch: object) => ({
  external_transaction_id: null,
  date: "2026-12-10",
  konto: "wise",
  zweck: null,
  einnahmeart: null,
  ausgabeart: null,
  anlass: null,
  receipt_url: null,
  contact_id: null,
  raw_import_id: null,
  manuell: [],
  geprueft_am: null,
  ...patch,
});

const Detail = () => <p>transfer page {useParams().transferId}</p>;

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/admin/buchungen"]}>
        <Routes>
          <Route path="/admin/buchungen" element={<AdminBookings />} />
          <Route path="/admin/transfers/:transferId" element={<Detail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  db.rpc.mockReset().mockResolvedValue({ error: null });
  db.tables = {
    transactions: [
      booking({ transaction_id: "T1", amount: -233, reference: "XE EUROPE", kategorie: "ausgabe", ausgabeart: "projekttransfer" }),
      booking({ transaction_id: "T2", amount: -90, reference: "Software", kategorie: "ausgabe", ausgabeart: "werkzeug" }),
    ],
    v_uganda_transfers: [{ transaction_id: "T1", external_transaction_id: "XE/1" }],
  };
});
afterEach(cleanup);

describe("AdminBookings", () => {
  it("führt einen Projekttransfer auf seine Detailseite", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: /Open transfer: XE EUROPE/ }));
    expect(await screen.findByText("transfer page XE/1")).toBeTruthy();
  });

  it("speichert nur, was geändert wurde", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: /Edit booking: Software/ }));
    fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: "Lizenz" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(db.rpc).toHaveBeenCalledWith("fn_buchung_zuordnen", {
        p_transaction_id: "T2",
        p_contact_id: null,
        p_neu_vorname: null,
        p_neu_nachname: null,
        p_art: null,
        p_zweck: "Lizenz",
        p_receipt_url: null,
        p_absender_merken: false,
      }),
    );
  });
});
