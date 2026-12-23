import { describe, expect, it } from "vitest";
import { hintsByBooking, openApplications, selectableTypes, toCsv, type Booking, type Contact, type Lead } from "./bookings";

const booking = (patch: Partial<Booking>): Booking => ({
  transaction_id: "t1",
  external_transaction_id: null,
  date: "2026-12-10",
  konto: "wise",
  amount: 50,
  reference: "Spende",
  zweck: null,
  kategorie: "einnahme",
  einnahmeart: "einmalspende",
  ausgabeart: null,
  anlass: null,
  receipt_url: null,
  contact_id: null,
  raw_import_id: null,
  manuell: [],
  geprueft_am: null,
  ...patch,
});

const contact = (patch: Partial<Contact> = {}): Contact => ({
  contact_id: "c1",
  first_name: "Erika",
  last_name: "Muster",
  company_name: null,
  email: null,
  is_mitglied: false,
  ...patch,
});

const today = new Date("2026-12-23T12:00:00Z");
const hints = (rows: Booking[], contacts: Contact[] = [], transfers: string[] = []) =>
  hintsByBooking(rows, new Map(contacts.map((c) => [c.contact_id, c])), new Set(transfers), today);

describe("hintsByBooking", () => {
  it("meldet Einnahmen ohne Person, aber keinen Cashback", () => {
    expect(hints([booking({})]).get("t1")).toEqual(["sender"]);
    expect(hints([booking({ reference: "Cashback" })]).get("t1")).toEqual([]);
  });

  it("verlangt Belege für Ausgaben, nicht für Gebühren und Transfers", () => {
    const expense = { kategorie: "ausgabe", einnahmeart: null, ausgabeart: "werkzeug", amount: -90 };
    expect(hints([booking(expense)]).get("t1")).toEqual(["receipt"]);
    expect(hints([booking({ ...expense, ausgabeart: "gebuehren" })]).get("t1")).toEqual([]);
    expect(hints([booking(expense)], [], ["t1"]).get("t1")).toEqual([]);
  });

  it("zeigt nur die erste, frische Spende eines Nicht-Mitglieds", () => {
    const rows = [booking({ contact_id: "c1" }), booking({ transaction_id: "t2", contact_id: "c1", date: "2026-12-20" })];
    const result = hints(rows, [contact()]);
    expect(result.get("t1")).toEqual(["first"]);
    expect(result.get("t2")).toEqual([]);
    expect(hints(rows, [contact({ is_mitglied: true })]).get("t1")).toEqual([]);
    expect(hints([booking({ contact_id: "c1", date: "2026-10-01" })], [contact()]).get("t1")).toEqual([]);
  });
});

describe("openApplications", () => {
  const lead = (patch: Partial<Lead>): Lead => ({
    id: 1,
    donor_name: "Erika Muster",
    donor_email: "erika@example.org",
    monthly_amount: 25,
    request_waiver: false,
    payment_status: "pending",
    submitted_at: "2026-12-18T10:00:00Z",
    geprueft_am: null,
    ...patch,
  });

  it("fasst mehrfach abgeschickte Anträge je Adresse zusammen", () => {
    const [only, ...rest] = openApplications([
      lead({}),
      lead({ id: 2, donor_email: "Erika@example.org ", payment_status: "mitglied", submitted_at: "2026-12-18T10:05:00Z" }),
    ]);
    expect(rest).toEqual([]);
    expect(only.ids).toEqual([1, 2]);
    expect(only.state).toBe("member");
  });

  it("lässt gesehene weg", () => {
    expect(openApplications([lead({ geprueft_am: "2026-12-19T00:00:00Z" })])).toEqual([]);
  });
});

describe("selectableTypes", () => {
  it("lässt Transfers und Umbuchungen nicht umwählen", () => {
    expect(selectableTypes(booking({ kategorie: "spendentransfer" }))).toEqual([]);
    expect(selectableTypes(booking({ kategorie: "ausgabe", ausgabeart: "projekttransfer" }))).toEqual([]);
    expect(selectableTypes(booking({ kategorie: "interne umbuchung" }))).toEqual([]);
  });
});

describe("toCsv", () => {
  it("entschärft Formeln in Freitext", () => {
    expect(toCsv([booking({ reference: '=1+"x"' })], new Map())).toContain(`"'=1+""x"""`);
  });
});
