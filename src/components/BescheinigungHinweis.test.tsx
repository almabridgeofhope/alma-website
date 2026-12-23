// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LanguageProvider } from "@/contexts/LanguageContext";
import BescheinigungHinweis from "./BescheinigungHinweis";

describe("BescheinigungHinweis", () => {
  it("verlinkt Spendenformular und Vereinsadresse", () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <BescheinigungHinweis />
        </LanguageProvider>
      </MemoryRouter>,
    );

    const ziele = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(ziele).toEqual(["/donation", "mailto:info@almabridgeofhope.org"]);
  });
});
