import { AUSGABE_ARTEN, EINNAHME_ARTEN } from "./cashflowArten";

export interface Booking {
  transaction_id: string;
  external_transaction_id: string | null;
  date: string;
  konto: string;
  amount: number;
  reference: string | null;
  zweck: string | null;
  kategorie: string;
  einnahmeart: string | null;
  ausgabeart: string | null;
  anlass: string | null;
  receipt_url: string | null;
  contact_id: string | null;
  raw_import_id: string | null;
  manuell: string[];
  geprueft_am: string | null;
}

export interface Contact {
  contact_id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  email: string | null;
  is_mitglied: boolean;
}

export interface Lead {
  id: number;
  donor_name: string | null;
  donor_email: string | null;
  monthly_amount: number | null;
  request_waiver: boolean | null;
  payment_status: string | null;
  submitted_at: string;
  geprueft_am: string | null;
}

export type Hint = "sender" | "receipt" | "first";

export const HINTS: Record<Hint, { tile: string; badge: string }> = {
  sender: { tile: "Unknown sender", badge: "who is it?" },
  receipt: { tile: "Receipt missing", badge: "receipt" },
  first: { tile: "First-time donors", badge: "say thanks" },
};

const FIRST_TIME_DAYS = 30;

export const isInternal = (booking: Booking): boolean => booking.kategorie === "interne umbuchung";

export const contactName = (contact: Contact | undefined): string | null => {
  if (!contact) return null;
  const person = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
  return contact.company_name || person || contact.email;
};

export const typeKey = (booking: Booking): string =>
  (booking.kategorie === "einnahme" ? booking.einnahmeart : booking.ausgabeart) ?? "";

export const typeLabel = (booking: Booking): string => {
  if (isInternal(booking)) return "Internal move";
  const arten = booking.kategorie === "einnahme" ? EINNAHME_ARTEN : AUSGABE_ARTEN;
  return arten.find((art) => art.key === typeKey(booking))?.label ?? typeKey(booking);
};

/** Arten, die sich wählen lassen. Leer: die Art folgt aus dem Transfer oder ist eine Umbuchung. */
export const selectableTypes = (booking: Booking): { key: string; label: string }[] => {
  if (booking.kategorie === "einnahme") return EINNAHME_ARTEN;
  if (booking.kategorie !== "ausgabe" || booking.ausgabeart === "projekttransfer") return [];
  return AUSGABE_ARTEN.filter((art) => !["projekttransfer", "nicht_zugeordnet"].includes(art.key));
};

/** Belege eines Transfers hängen an seinen Positionen, Gebühren haben keine. */
const needsReceipt = (booking: Booking, isTransfer: boolean): boolean =>
  !isTransfer &&
  booking.kategorie === "ausgabe" &&
  !["gebuehren", "projekttransfer"].includes(booking.ausgabeart ?? "");

const isUnknownSender = (booking: Booking): boolean =>
  booking.kategorie === "einnahme" &&
  !booking.contact_id &&
  !booking.anlass &&
  !/cashback/i.test(booking.reference ?? "");

/** Die erste Spende je Kontakt, solange sie frisch, ungesehen und nicht von einem Mitglied ist. */
const firstDonations = (bookings: Booking[], contacts: Map<string, Contact>, today: Date): Set<string> => {
  const earliest = new Map<string, Booking>();
  bookings
    .filter((b) => b.kategorie === "einnahme" && b.contact_id)
    .forEach((b) => {
      const known = earliest.get(b.contact_id as string);
      if (!known || b.date < known.date) earliest.set(b.contact_id as string, b);
    });
  const since = new Date(today.getTime() - FIRST_TIME_DAYS * 86_400_000).toISOString().slice(0, 10);
  return new Set(
    [...earliest.values()]
      .filter((b) => b.date >= since && !b.geprueft_am && Number(b.amount) >= 1)
      .filter((b) => ["einmalspende", "dauerspende"].includes(b.einnahmeart ?? ""))
      .filter((b) => !contacts.get(b.contact_id as string)?.is_mitglied)
      .map((b) => b.transaction_id),
  );
};

export const hintsByBooking = (
  bookings: Booking[],
  contacts: Map<string, Contact>,
  transferIds: Set<string>,
  today: Date = new Date(),
): Map<string, Hint[]> => {
  const first = firstDonations(bookings, contacts, today);
  return new Map(
    bookings.map((booking) => {
      const hints: Hint[] = [];
      const isTransfer = transferIds.has(booking.transaction_id);
      if (isUnknownSender(booking)) hints.push("sender");
      if (needsReceipt(booking, isTransfer) && !booking.receipt_url) hints.push("receipt");
      if (first.has(booking.transaction_id)) hints.push("first");
      return [booking.transaction_id, hints];
    }),
  );
};

export type MemberState = "member" | "waiver" | "waiting";

export interface Application {
  ids: number[];
  name: string;
  monthlyAmount: number | null;
  submittedAt: string;
  state: MemberState;
}

const memberState = (all: Lead[], latest: Lead): MemberState => {
  if (all.some((lead) => lead.payment_status === "mitglied")) return "member";
  return latest.request_waiver ? "waiver" : "waiting";
};

/** Ein Eintrag je Person, auch wenn das Formular mehrmals abgeschickt wurde. */
export const openApplications = (leads: Lead[]): Application[] => {
  const byPerson = new Map<string, Lead[]>();
  leads.forEach((lead) => {
    const key = lead.donor_email?.trim().toLowerCase() || `lead-${lead.id}`;
    byPerson.set(key, [...(byPerson.get(key) ?? []), lead]);
  });
  return [...byPerson.values()]
    .filter((all) => all.some((lead) => !lead.geprueft_am))
    .map((all) => {
      const latest = all.reduce((a, b) => (b.submitted_at > a.submitted_at ? b : a));
      return {
        ids: all.map((lead) => lead.id),
        name: latest.donor_name || latest.donor_email || "Unnamed",
        monthlyAmount: latest.monthly_amount,
        submittedAt: latest.submitted_at,
        state: memberState(all, latest),
      };
    })
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
};

/** Text, der in einer Tabellenkalkulation nicht als Formel laufen darf. */
const csvText = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const toCsv = (bookings: Booking[], contacts: Map<string, Contact>): string => {
  const rows = bookings.map((b) =>
    [
      b.date,
      csvText(contactName(contacts.get(b.contact_id ?? "")) ?? ""),
      csvText(b.reference ?? ""),
      csvText(typeLabel(b)),
      csvText(b.zweck ?? ""),
      csvText(b.konto),
      Number(b.amount).toFixed(2),
    ].join(","),
  );
  return ["Date,Person,Reference,Type,Purpose,Account,Amount EUR", ...rows].join("\r\n");
};
