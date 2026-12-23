import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAssignBooking } from "./bookingQueries";
import { contactName, selectableTypes, typeKey, typeLabel, type Booking, type Contact, type Hint } from "./bookings";
import { formatDate, formatEur } from "./format";
import { openReceipt } from "./queries";
import { useReceiptPicker } from "./useReceiptPicker";

const NEW_CONTACT = "new";
const SELECT_CLASS = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60";

interface BookingPanelProps {
  booking: Booking;
  contacts: Contact[];
  hints: Hint[];
  onClose: () => void;
}

const origin = (booking: Booking, field: string): string =>
  booking.manuell.includes(field) ? "changed by hand" : "set automatically";

const missingPerson = (booking: Booking): string =>
  booking.kategorie === "einnahme" ? "not recognised" : "optional";

const BookingPanel = ({ booking, contacts, hints, onClose }: BookingPanelProps) => {
  const [person, setPerson] = useState(booking.contact_id ?? "");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [type, setType] = useState(typeKey(booking));
  const [purpose, setPurpose] = useState(booking.zweck ?? "");
  const [receipt, setReceipt] = useState<{ name: string; url: string } | null>(null);
  const [remember, setRemember] = useState(true);
  const { pick, isPicking } = useReceiptPicker();
  const assign = useAssignBooking();

  const types = selectableTypes(booking);
  const canRemember = booking.konto === "wise" && booking.kategorie === "einnahme" && !!booking.raw_import_id;
  const personChanged = person !== "" && person !== (booking.contact_id ?? "");
  const nameMissing = person === NEW_CONTACT && !firstName.trim() && !lastName.trim();

  const chooseReceipt = async () => {
    const file = await pick("ueberweisung");
    if (file) setReceipt(file);
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const isNew = person === NEW_CONTACT;
    assign.mutate(
      {
        transactionId: booking.transaction_id,
        contactId: personChanged && !isNew ? person : undefined,
        newFirstName: isNew ? firstName : undefined,
        newLastName: isNew ? lastName : undefined,
        type: type !== typeKey(booking) ? type : undefined,
        purpose: purpose !== (booking.zweck ?? "") ? purpose : undefined,
        receiptUrl: receipt?.url,
        rememberSender: canRemember && personChanged && remember,
      },
      {
        onSuccess: () => {
          toast.success("Booking saved.");
          onClose();
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <Sheet open onOpenChange={(open) => !open && !assign.isPending && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="tabular-nums">{formatEur(booking.amount)}</SheetTitle>
          <SheetDescription className="break-words">
            {formatDate(booking.date)} · {booking.konto} · {booking.reference}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={save} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="booking-person">
              Person{" "}
              <span className="text-xs font-normal text-muted-foreground">
                {booking.contact_id ? origin(booking, "person") : missingPerson(booking)}
              </span>
            </Label>
            <select id="booking-person" className={SELECT_CLASS} value={person} onChange={(e) => setPerson(e.target.value)}>
              {!booking.contact_id && <option value="">– choose –</option>}
              <option value={NEW_CONTACT}>+ New contact</option>
              {contacts
                .map((c) => ({ id: c.contact_id, name: contactName(c) ?? c.contact_id }))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>

          {person === NEW_CONTACT && (
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="First name" placeholder="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              <Input aria-label="Last name" placeholder="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          )}

          {canRemember && personChanged && (
            <div className="flex items-center gap-2">
              <Checkbox id="booking-remember" checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
              <Label htmlFor="booking-remember" className="font-normal">
                Remember this sender for next time
              </Label>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="booking-type">
              Type{" "}
              <span className="text-xs font-normal text-muted-foreground">{origin(booking, "art")}</span>
            </Label>
            <select
              id="booking-type"
              className={SELECT_CLASS}
              value={type}
              disabled={types.length === 0}
              onChange={(e) => setType(e.target.value)}
            >
              {types.length === 0 && <option value={type}>{typeLabel(booking)}</option>}
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="booking-purpose">Purpose</Label>
            <Input
              id="booking-purpose"
              value={purpose}
              placeholder={booking.amount < 0 ? "What was it for?" : "optional"}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={isPicking} onClick={chooseReceipt}>
              {isPicking && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {receipt || booking.receipt_url ? "Replace receipt" : "Attach receipt"}
            </Button>
            {receipt && <span className="min-w-0 break-all text-sm text-muted-foreground">{receipt.name}</span>}
            {!receipt && booking.receipt_url && (
              <Button type="button" variant="ghost" onClick={() => openReceipt(booking.receipt_url as string)}>
                <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                Open
              </Button>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={assign.isPending || nameMissing}>
              {assign.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {hints.includes("first") ? "Save and mark seen" : "Save"}
            </Button>
            <Button type="button" variant="ghost" disabled={assign.isPending} onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
};

export default BookingPanel;
