import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { Booking, Contact, Lead } from "./bookings";

const PAGE_SIZE = 1000;

export interface PendingPayment {
  import_id: string;
  imported_at: string;
  provider: string;
  donor_name: string | null;
  total_amount: number;
  payment_status: string | null;
}

interface Page<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/** Die API liefert höchstens 1000 Zeilen je Anfrage; eine gekappte Liste sähe vollständig aus. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) return rows;
  }
}

const bookingsKey = ["admin", "bookings"] as const;

async function fetchBookingData() {
  const [bookings, contacts, leads, pending, transfers] = await Promise.all([
    fetchAll<Booking>((from, to) =>
      supabase
        .from("transactions")
        .select(
          "transaction_id, external_transaction_id, date, konto, amount, reference, zweck, kategorie, einnahmeart, ausgabeart, anlass, receipt_url, contact_id, raw_import_id, manuell, geprueft_am",
        )
        .order("date", { ascending: false })
        .order("transaction_id", { ascending: false })
        .range(from, to),
    ),
    fetchAll<Contact>((from, to) =>
      supabase
        .from("contacts")
        .select("contact_id, first_name, last_name, company_name, email, is_mitglied")
        .order("contact_id")
        .range(from, to),
    ),
    fetchAll<Lead>((from, to) =>
      supabase
        .from("membership_leads")
        .select("id, donor_name, donor_email, monthly_amount, request_waiver, payment_status, submitted_at, geprueft_am")
        .order("id")
        .range(from, to),
    ),
    fetchAll<PendingPayment>((from, to) =>
      supabase
        .from("donation_imports")
        .select("import_id, imported_at, provider, donor_name, total_amount, payment_status")
        .eq("status", "pending")
        .in("provider", ["stripe", "wise", "paypal"])
        .order("imported_at", { ascending: false })
        .range(from, to),
    ),
    fetchAll<{ transaction_id: string; external_transaction_id: string | null }>((from, to) =>
      supabase
        .from("v_uganda_transfers")
        .select("transaction_id, external_transaction_id")
        .order("transaction_id")
        .range(from, to),
    ),
  ]);
  return { bookings, contacts, leads, pending, transfers };
}

export const useBookingData = () => useQuery({ queryKey: bookingsKey, queryFn: fetchBookingData });

export interface Assignment {
  transactionId: string;
  contactId?: string;
  newFirstName?: string;
  newLastName?: string;
  type?: string;
  purpose?: string;
  receiptUrl?: string;
  rememberSender?: boolean;
}

export const useAssignBooking = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (a: Assignment) => {
      const { error } = await supabase.rpc("fn_buchung_zuordnen", {
        p_transaction_id: a.transactionId,
        p_contact_id: a.contactId ?? null,
        p_neu_vorname: a.newFirstName ?? null,
        p_neu_nachname: a.newLastName ?? null,
        p_art: a.type ?? null,
        p_zweck: a.purpose ?? null,
        p_receipt_url: a.receiptUrl ?? null,
        p_absender_merken: a.rememberSender ?? false,
      });
      if (error) throw new Error(error.message);
    },
    // Verlauf, Beitragskonten und offene Ausgaben hängen an denselben Buchungen.
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin"] }),
  });
};

export const useMarkApplicationSeen = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: number[]) => {
      const { data, error } = await supabase
        .from("membership_leads")
        .update({ geprueft_am: new Date().toISOString() })
        .in("id", ids)
        .select("id");
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error("Nothing was saved: the application may not be changed.");
    },
    onSuccess: () => client.invalidateQueries({ queryKey: bookingsKey }),
  });
};
