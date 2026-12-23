import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { AUSGABE_ARTEN } from "./cashflowArten";
import { financeKeys } from "./financeQueries";

/** Automatisch gebuchte Ausgaben, denen noch niemand einen Zweck gegeben hat. */
export interface UnsortedExpense {
  transaction_id: string;
  date: string;
  amount: number;
  reference: string | null;
  receipt_url: string | null;
}

export interface ExpenseSorting {
  transactionId: string;
  art: string;
  zweck: string;
  /** Nur gesetzt, wenn gerade ein Beleg gewaehlt wurde; sonst bleibt der vorhandene. */
  receiptUrl?: string;
}

/** "projekttransfer" und "nicht_zugeordnet" ergeben sich aus den Positionen, sie werden nicht gewaehlt. */
const ABGELEITETE_ARTEN = ["projekttransfer", "nicht_zugeordnet"];
export const EXPENSE_TYPES = AUSGABE_ARTEN.filter((art) => !ABGELEITETE_ARTEN.includes(art.key));

const unsortedKey = ["admin", "finance", "unsorted-expenses"] as const;

export const useUnsortedExpenses = () =>
  useQuery({
    queryKey: unsortedKey,
    queryFn: async (): Promise<UnsortedExpense[]> => {
      const { data, error } = await supabase
        .from("transactions")
        .select("transaction_id, date, amount, reference, receipt_url")
        .eq("kategorie", "ausgabe")
        .eq("ausgabeart", "sonstiges")
        .or("zweck.is.null,zweck.eq.")
        .order("date", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as UnsortedExpense[];
    },
  });

export const useSortExpense = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ transactionId, art, zweck, receiptUrl }: ExpenseSorting) => {
      const werte = { ausgabeart: art, zweck: zweck.trim(), ...(receiptUrl && { receipt_url: receiptUrl }) };
      const { data, error } = await supabase
        .from("transactions")
        .update(werte)
        .eq("transaction_id", transactionId)
        .select("transaction_id");
      if (error) throw new Error(error.message);
      // Ohne Schreibrecht aendert die Datenbank still null Zeilen.
      if (!data?.length) throw new Error("Nothing was saved: the booking was not found or may not be changed.");
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: unsortedKey });
      // Verlauf und Deckung haengen unter diesem Schluessel und zeigen die Art.
      void client.invalidateQueries({ queryKey: financeKeys.erwartung });
    },
  });
};
