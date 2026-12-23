import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";

const KONTAKT_EMAIL = "info@almabridgeofhope.org";

/** Steht unter der IBAN: eine Direktüberweisung bringt keine E-Mail-Adresse mit. */
const BescheinigungHinweis = () => {
  const { t } = useLanguage();
  const linkKlasse = "underline hover:text-primary transition-colors";

  return (
    <p className="mt-3 text-sm text-muted-foreground">
      {t("bank.receiptHint.question")}{" "}
      <Link to="/donation" className={linkKlasse}>
        {t("bank.receiptHint.form")}
      </Link>{" "}
      {t("bank.receiptHint.or")}{" "}
      <a href={`mailto:${KONTAKT_EMAIL}`} className={`${linkKlasse} break-all`}>
        {KONTAKT_EMAIL}
      </a>
      .
    </p>
  );
};

export default BescheinigungHinweis;
