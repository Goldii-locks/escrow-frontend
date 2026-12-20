import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import WizardTabs from "@/app/components/WizardTabs";

const tabs = [
  { id: "details", label: "1. Details", helper: "Participants and funding" },
  { id: "milestones", label: "2. Scope", helper: "Assets, requirements, milestones" },
  { id: "review", label: "3. Review", helper: "Check before submitting" },
];

function Harness({ initialActive = "details" }: { initialActive?: string }) {
  const [activeId, setActiveId] = useState(initialActive);
  return (
    <WizardTabs
      tabs={tabs}
      activeId={activeId}
      onSelect={setActiveId}
    />
  );
}

describe("WizardTabs", () => {
  it("renders three tabs with aria-selected on the active one and roving tabIndex", () => {
    render(<Harness initialActive="details" />);

    const tabEls = screen.getAllByRole("tab");
    expect(tabEls).toHaveLength(3);

    expect(tabEls[0]).toHaveAttribute("aria-selected", "true");
    expect(tabEls[0]).toHaveAttribute("tabindex", "0");
    expect(tabEls[1]).toHaveAttribute("aria-selected", "false");
    expect(tabEls[1]).toHaveAttribute("tabindex", "-1");
    expect(tabEls[2]).toHaveAttribute("aria-selected", "false");
    expect(tabEls[2]).toHaveAttribute("tabindex", "-1");
  });

  it("moves aria-selected and tabIndex=0 to the clicked tab", () => {
    render(<Harness initialActive="details" />);

    fireEvent.click(screen.getByRole("tab", { name: /2. Scope/i }));

    expect(screen.getByRole("tab", { name: /2. Scope/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: /2. Scope/i })).toHaveAttribute(
      "tabindex",
      "0",
    );
    expect(screen.getByRole("tab", { name: /1. Details/i })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("ArrowRight wraps from last to first and moves focus", () => {
    render(<Harness initialActive="review" />);

    const lastTab = screen.getByRole("tab", { name: /3. Review/i });
    lastTab.focus();
    expect(lastTab).toHaveFocus();

    fireEvent.keyDown(lastTab, { key: "ArrowRight" });

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    expect(firstTab).toHaveAttribute("aria-selected", "true");
    expect(firstTab).toHaveFocus();
  });

  it("ArrowLeft wraps from first to last and moves focus", () => {
    render(<Harness initialActive="details" />);

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    firstTab.focus();
    expect(firstTab).toHaveFocus();

    fireEvent.keyDown(firstTab, { key: "ArrowLeft" });

    const lastTab = screen.getByRole("tab", { name: /3. Review/i });
    expect(lastTab).toHaveAttribute("aria-selected", "true");
    expect(lastTab).toHaveFocus();
  });

  it("ArrowRight advances one tab in the middle", () => {
    render(<Harness initialActive="details" />);

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    firstTab.focus();

    fireEvent.keyDown(firstTab, { key: "ArrowRight" });

    const middleTab = screen.getByRole("tab", { name: /2. Scope/i });
    expect(middleTab).toHaveAttribute("aria-selected", "true");
    expect(middleTab).toHaveFocus();
  });

  it("ArrowLeft goes back one tab in the middle", () => {
    render(<Harness initialActive="review" />);

    const lastTab = screen.getByRole("tab", { name: /3. Review/i });
    lastTab.focus();

    fireEvent.keyDown(lastTab, { key: "ArrowLeft" });

    const middleTab = screen.getByRole("tab", { name: /2. Scope/i });
    expect(middleTab).toHaveAttribute("aria-selected", "true");
    expect(middleTab).toHaveFocus();
  });

  it("Home jumps to the first tab and moves focus", () => {
    render(<Harness initialActive="review" />);

    const lastTab = screen.getByRole("tab", { name: /3. Review/i });
    lastTab.focus();

    fireEvent.keyDown(lastTab, { key: "Home" });

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    expect(firstTab).toHaveAttribute("aria-selected", "true");
    expect(firstTab).toHaveFocus();
  });

  it("End jumps to the last tab and moves focus", () => {
    render(<Harness initialActive="details" />);

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    firstTab.focus();

    fireEvent.keyDown(firstTab, { key: "End" });

    const lastTab = screen.getByRole("tab", { name: /3. Review/i });
    expect(lastTab).toHaveAttribute("aria-selected", "true");
    expect(lastTab).toHaveFocus();
  });

  it("other keys do nothing and are not default-prevented", () => {
    const preventDefault = vi.spyOn(Event.prototype, "preventDefault");

    render(<Harness initialActive="details" />);

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    firstTab.focus();

    fireEvent.keyDown(firstTab, { key: "Enter" });
    fireEvent.keyDown(firstTab, { key: " " });
    fireEvent.keyDown(firstTab, { key: "ArrowUp" });
    fireEvent.keyDown(firstTab, { key: "ArrowDown" });

    expect(preventDefault).not.toHaveBeenCalled();

    preventDefault.mockRestore();
  });

  it("prevents default on arrow, home, end keys", () => {
    const preventDefault = vi.spyOn(Event.prototype, "preventDefault");

    render(<Harness initialActive="details" />);

    const firstTab = screen.getByRole("tab", { name: /1. Details/i });
    firstTab.focus();

    fireEvent.keyDown(firstTab, { key: "ArrowRight" });

    expect(preventDefault).toHaveBeenCalled();

    preventDefault.mockRestore();
  });
});
