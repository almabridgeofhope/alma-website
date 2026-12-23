import { useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DriveFile } from "@/lib/googleDrive";
import { formatDate, formatEur } from "./format";
import { openReceipt } from "./queries";
import { EXPENSE_TYPES, useSortExpense, type UnsortedExpense } from "./unsortedExpenses";
import { useReceiptPicker } from "./useReceiptPicker";

interface SortExpenseDialogProps {
  expense: UnsortedExpense;
  onClose: () => void;
}

const SortExpenseDialog = ({ expense, onClose }: SortExpenseDialogProps) => {
  const [art, setArt] = useState("sonstiges");
  const [zweck, setZweck] = useState("");
  const [beleg, setBeleg] = useState<DriveFile | null>(null);
  const { pick, isPicking } = useReceiptPicker();
  const zuordnen = useSortExpense();

  const belegWaehlen = async () => {
    const datei = await pick("ueberweisung");
    if (datei) setBeleg(datei);
  };

  const speichern = (event: React.FormEvent) => {
    event.preventDefault();
    zuordnen.mutate(
      { transactionId: expense.transaction_id, art, zweck, receiptUrl: beleg?.url },
      {
        onSuccess: () => {
          toast.success("Expense sorted.");
          onClose();
        },
        onError: (fehler) => toast.error(fehler.message),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !zuordnen.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sort expense</DialogTitle>
          <DialogDescription>
            {expense.reference} · {formatDate(expense.date)} · {formatEur(expense.amount)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={speichern} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="expense-type">Type</Label>
            <Select value={art} onValueChange={setArt}>
              <SelectTrigger id="expense-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_TYPES.map((eintrag) => (
                  <SelectItem key={eintrag.key} value={eintrag.key}>
                    {eintrag.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="expense-purpose">Purpose</Label>
            <Input
              id="expense-purpose"
              value={zweck}
              onChange={(event) => setZweck(event.target.value)}
              placeholder="What was it for?"
              required
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={isPicking} onClick={belegWaehlen}>
              {isPicking && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {beleg || expense.receipt_url ? "Replace receipt" : "Attach receipt"}
            </Button>
            {beleg && <span className="min-w-0 break-all text-sm text-muted-foreground">{beleg.name}</span>}
            {!beleg && expense.receipt_url && (
              <Button type="button" variant="ghost" onClick={() => openReceipt(expense.receipt_url)}>
                <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                Open
              </Button>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={zuordnen.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={zuordnen.isPending || zweck.trim() === ""}>
              {zuordnen.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default SortExpenseDialog;
