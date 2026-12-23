import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatEur } from "./format";
import SortExpenseDialog from "./SortExpenseDialog";
import { useUnsortedExpenses, type UnsortedExpense } from "./unsortedExpenses";

const VORSCHAU = 3;

/** Erscheint nur, solange etwas offen ist. Ein Ladefehler ist sichtbar und nicht „nichts offen“. */
const UnsortedExpensesCard = () => {
  const offen = useUnsortedExpenses();
  const [alle, setAlle] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<UnsortedExpense | null>(null);

  if (offen.isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Expenses to sort could not be loaded</AlertTitle>
        <AlertDescription>{(offen.error as Error).message}</AlertDescription>
      </Alert>
    );
  }

  const zeilen = offen.data ?? [];
  if (zeilen.length === 0) return null;
  const sichtbar = alle ? zeilen : zeilen.slice(0, VORSCHAU);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-base">
          {zeilen.length === 1 ? "1 expense to sort" : `${zeilen.length} expenses to sort`}
        </CardTitle>
        {zeilen.length > VORSCHAU && (
          <Button variant="link" size="sm" onClick={() => setAlle(!alle)}>
            {alle ? "Show fewer" : "Show all"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="pb-3">
        <ul className="divide-y divide-border">
          {sichtbar.map((zeile) => (
            <li key={zeile.transaction_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
              <span className="w-24 text-muted-foreground">{formatDate(zeile.date)}</span>
              <span className="min-w-[10rem] flex-1 break-words">{zeile.reference}</span>
              <span className="whitespace-nowrap tabular-nums">{formatEur(zeile.amount)}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGewaehlt(zeile)}
                aria-label={`Sort ${zeile.reference}, ${formatEur(zeile.amount)}`}
              >
                Sort
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
      {gewaehlt && (
        <SortExpenseDialog key={gewaehlt.transaction_id} expense={gewaehlt} onClose={() => setGewaehlt(null)} />
      )}
    </Card>
  );
};

export default UnsortedExpensesCard;
