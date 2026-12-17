/**
 * Unit tests for SkipToMainContent
 *
 * Covers:
 *  - link renders with the correct href
 *  - accessible name / visible text
 *  - visible-on-focus Tailwind classes (sr-only base + focus: overrides)
 *
 * Class names are taken verbatim from app/components/SkipToMainContent.tsx
 * so this test fails if the classes are removed or renamed.
 */

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SkipToMainContent from "@/app/components/SkipToMainContent";

describe("SkipToMainContent", () => {
  it("renders a link pointing at #main-content", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "#main-content");
  });

  it("has the correct accessible label text", () => {
    render(<SkipToMainContent />);
    expect(
      screen.getByRole("link", { name: "Skip to main content" })
    ).toBeInTheDocument();
  });

  it("is visually hidden by default via sr-only", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toHaveClass("sr-only");
  });

  it("has focus:not-sr-only to become visible on focus", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toHaveClass("focus:not-sr-only");
  });

  it("has focus:fixed for positioned overlay on focus", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toHaveClass("focus:fixed");
  });

  it("has focus:z-100 to stay above other content on focus", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toHaveClass("focus:z-100");
  });

  it("has focus:bg-white and focus:text-gray-950 for visibility on focus", () => {
    render(<SkipToMainContent />);
    const link = screen.getByRole("link", { name: /skip to main content/i });
    expect(link).toHaveClass("focus:bg-white");
    expect(link).toHaveClass("focus:text-gray-950");
  });
});
