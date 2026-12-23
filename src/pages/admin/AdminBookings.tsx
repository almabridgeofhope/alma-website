import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, Download } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import BookingPanel from "@/admin/BookingPanel";
import { useBookingData, useMarkApplicationSeen } from "@/admin/bookingQueries";
import {
  contactName,
  HINTS,
  hintsByBooking,
  isInternal,
  openApplications,
  toCsv,
  typeLabel,
  type Booking,
  type Contact,
  type Hint,
  type MemberState,
} from "@/admin/bookings";
import { formatDate, formatEur } from "@/admin/format";
import { useNoIndex } from "@/admin/useNoIndex";
import { cn } from "@/lib/utils";

type Tile = Hint | "members" | "pending";

const SELECT_CLASS = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const MEMBER_STATE: Record<MemberState, string> = {
  member: "member, first payment received",
  waiver: "asks for a fee waiver – decide",
  waiting: "waiting for the first payment",
};

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

const AdminBookings = () => {
  useNoIndex("Bookings · Project accounting");
  const navigate = useNavigate();
  const data = useBookingData();
  const markSeen = useMarkApplicationSeen();

  const [tile, setTile] = useState<Tile | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [direction, setDirection] = useState("");
  const [account, setAccount] = useState("");
  const [search, setSearch] = useState("");
  const [internal, setInternal] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const bookings = useMemo(() => data.data?.bookings ?? [], [data.data]);
  const contacts = useMemo(
    () => new Map<string, Contact>((data.data?.contacts ?? []).map((c) => [c.contact_id, c])),
    [data.data],
  );
  const transferLinks = useMemo(
    () => new Map((data.data?.transfers ?? []).map((t) => [t.transaction_id, t.external_transaction_id])),
    [data.data],
  );
  const hints = useMemo(
    () => hintsByBooking(bookings, contacts, new Set(transferLinks.keys())),
    [bookings, contacts, transferLinks],
  );
  const applications = useMemo(() => openApplications(data.data?.leads ?? []), [data.data]);
  const pending = data.data?.pending ?? [];
  const months = [...new Set(bookings.map((b) => b.date.slice(0, 7)))];
  const shownMonth = month ?? months[0] ?? "";

  if (data.isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Bookings could not be loaded</AlertTitle>
        <AlertDescription>{(data.error as Error).message}</AlertDescription>
      </Alert>
    );
  }
  if (data.isPending) return <Skeleton className="h-96 w-full" />;

  const hintFilter = tile && tile in HINTS ? (tile as Hint) : null;
  const needle = search.trim().toLowerCase();
  const rows = bookings.filter((b) => {
    if (hintFilter) {
      if (!hints.get(b.transaction_id)?.includes(hintFilter)) return false;
    } else if (shownMonth && !b.date.startsWith(shownMonth)) return false;
    if (!internal && isInternal(b)) return false;
    if (direction && (direction === "in") !== b.amount > 0) return false;
    if (account && b.konto !== account) return false;
    const text = `${contactName(contacts.get(b.contact_id ?? "")) ?? ""} ${b.reference ?? ""} ${b.zweck ?? ""} ${b.amount}`;
    return text.toLowerCase().includes(needle);
  });

  const total = (keep: (amount: number) => boolean) =>
    rows.filter((b) => !isInternal(b) && keep(Number(b.amount))).reduce((sum, b) => sum + Number(b.amount), 0);

  const tiles: { key: Tile; label: string; count: number }[] = [
    { key: "members" as Tile, label: "New members", count: applications.length },
    ...(Object.keys(HINTS) as Hint[]).map((key) => ({
      key: key as Tile,
      label: HINTS[key].tile,
      count: [...hints.values()].filter((list) => list.includes(key)).length,
    })),
    { key: "pending" as Tile, label: "Money on the way", count: pending.length },
  ].filter((t) => t.count > 0);

  /** Ein Transfer nach Uganda wird auf seiner eigenen Seite bearbeitet. */
  const transferOf = (booking: Booking) => transferLinks.get(booking.transaction_id) ?? null;
  const open = (booking: Booking) => {
    const transfer = transferOf(booking);
    if (transfer) navigate(`/admin/transfers/${encodeURIComponent(transfer)}`);
    else setSelected(booking.transaction_id);
  };
  const current = bookings.find((b) => b.transaction_id === selected);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Bookings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every payment in and out. Sorted automatically, correct it where it is wrong.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tile === t.key}
            onClick={() => setTile(tile === t.key ? null : t.key)}
            className={cn(
              "min-w-[10rem] rounded-lg border border-border bg-card px-4 py-2 text-left text-sm shadow-card",
              tile === t.key && "border-primary bg-primary-light",
            )}
          >
            <span className="block text-xl font-semibold tabular-nums">{t.count}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tile === "members" && (
        <Card>
          <CardContent className="divide-y divide-border py-2">
            {applications.map((a) => (
              <div key={a.ids.join("-")} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                <span className="w-24 text-muted-foreground">{formatDate(a.submittedAt)}</span>
                <span className="min-w-[10rem] flex-1 font-medium">{a.name}</span>
                <span className="tabular-nums">{formatEur(a.monthlyAmount)} / month</span>
                <Badge variant="secondary">{MEMBER_STATE[a.state]}</Badge>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={markSeen.isPending}
                  aria-label={`Mark application of ${a.name} as seen`}
                  onClick={() => markSeen.mutate(a.ids, { onError: (error) => toast.error(error.message) })}
                >
                  Mark as seen
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tile === "pending" && (
        <Card>
          <CardContent className="divide-y divide-border py-2">
            <p className="py-2 text-sm text-muted-foreground">Not booked yet, shown so nobody records it twice.</p>
            {pending.map((p) => (
              <div key={p.import_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                <span className="w-24 text-muted-foreground">{formatDate(p.imported_at)}</span>
                <span className="min-w-[10rem] flex-1">{p.donor_name}</span>
                <span className="text-muted-foreground">{p.provider}</span>
                <span className="tabular-nums">{formatEur(p.total_amount)}</span>
                <Badge variant="secondary">{p.payment_status === "paid" ? "received, not booked" : "expected"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="shadow-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <select
            aria-label="Month"
            className={SELECT_CLASS}
            value={shownMonth}
            disabled={!!hintFilter}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthName.format(new Date(`${m}-01T00:00:00Z`))}
              </option>
            ))}
          </select>
          <select aria-label="Direction" className={SELECT_CLASS} value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="">In and out</option>
            <option value="in">Money in</option>
            <option value="out">Money out</option>
          </select>
          <select aria-label="Account" className={SELECT_CLASS} value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">All accounts</option>
            {[...new Set(bookings.map((b) => b.konto))].sort().map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <Input
            className="min-w-[10rem] flex-1"
            aria-label="Search"
            placeholder="Search name, reference, amount"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="flex items-center gap-2">
            <Checkbox id="bookings-internal" checked={internal} onCheckedChange={(v) => setInternal(v === true)} />
            <Label htmlFor="bookings-internal" className="font-normal">
              internal moves
            </Label>
          </span>
          <Button variant="outline" onClick={() => download("bookings.csv", toCsv(rows, contacts))}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
        <div className="flex flex-wrap gap-x-5 border-b border-border px-4 py-2 text-sm text-muted-foreground">
          <span>
            {rows.length} bookings{hintFilter && " · all months"}
          </span>
          <span>
            In <b className="tabular-nums text-foreground">{formatEur(total((a) => a > 0))}</b>
          </span>
          <span>
            Out <b className="tabular-nums text-foreground">{formatEur(total((a) => a < 0))}</b>
          </span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Who / reference</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Open</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((b) => {
                const name = contactName(contacts.get(b.contact_id ?? ""));
                const title = name ?? b.reference ?? "–";
                return (
                  <TableRow key={b.transaction_id} className="cursor-pointer" onClick={() => open(b)}>
                    <TableCell className="whitespace-nowrap">{formatDate(b.date)}</TableCell>
                    <TableCell>
                      <span className="break-words">{title}</span>
                      {(b.zweck || (name && b.reference)) && (
                        <p className="max-w-xs truncate text-xs text-muted-foreground">{b.zweck || b.reference}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {typeLabel(b)}
                      {b.manuell.length > 0 && <p className="text-xs text-muted-foreground">changed by hand</p>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{b.konto}</TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-nowrap text-right tabular-nums",
                        b.amount > 0 && !isInternal(b) && "font-medium text-primary",
                      )}
                    >
                      {formatEur(b.amount)}
                    </TableCell>
                    <TableCell>
                      {hints.get(b.transaction_id)?.map((hint) => (
                        <Badge key={hint} variant={hint === "sender" ? "destructive" : "secondary"} className="mr-1">
                          {HINTS[hint].badge}
                        </Badge>
                      ))}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="rounded-md p-1 text-primary hover:bg-muted"
                        aria-label={`${transferOf(b) ? "Open transfer" : "Edit booking"}: ${title}, ${formatEur(b.amount)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          open(b);
                        }}
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nothing here.</p>}
        </div>
      </Card>

      {current && (
        <BookingPanel
          key={current.transaction_id}
          booking={current}
          contacts={[...contacts.values()]}
          hints={hints.get(current.transaction_id) ?? []}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
};

export default AdminBookings;
