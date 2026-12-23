import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import AddEvidenceModal from "@/app/components/AddEvidenceModal";
import DeliverableAttachModal from "@/app/components/DeliverableAttachModal";

describe("DeliverableAttachModal (#823)", () => {
  it("renders nothing while closed", () => {
    render(<DeliverableAttachModal isOpen={false} onClose={vi.fn()} milestoneIndex={0} />);
    expect(screen.queryByTestId("deliverable-attach-modal")).not.toBeInTheDocument();
  });

  it("requires some content before confirming", async () => {
    const onConfirm = vi.fn();
    render(
      <DeliverableAttachModal isOpen onClose={vi.fn()} onConfirm={onConfirm} milestoneIndex={1} />
    );
    expect(screen.getByTestId("deliverable-attach-modal-title")).toHaveTextContent("Milestone 2");
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-confirm"));
    expect(await screen.findByText(/Attach a link, note, or file/)).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("rejects an invalid link", async () => {
    render(<DeliverableAttachModal isOpen onClose={vi.fn()} milestoneIndex={0} />);
    fireEvent.change(screen.getByTestId("deliverable-attach-modal-link"), {
      target: { value: "not a url" },
    });
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-confirm"));
    expect(await screen.findByText("Please enter a valid link.")).toBeInTheDocument();
  });

  it("hashes the content, confirms and closes", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <DeliverableAttachModal isOpen onClose={onClose} onConfirm={onConfirm} milestoneIndex={0} />
    );
    fireEvent.change(screen.getByTestId("deliverable-attach-modal-link"), {
      target: { value: "https://example.com/work.pdf" },
    });
    fireEvent.change(screen.getByTestId("deliverable-attach-modal-note"), {
      target: { value: "all done" },
    });
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-confirm"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [hash, payload] = onConfirm.mock.calls[0];
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(payload).toMatchObject({ link: "https://example.com/work.pdf", note: "all done" });
  });

  it("shows the error when confirming fails", async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error("boom"));
    const onClose = vi.fn();
    render(
      <DeliverableAttachModal isOpen onClose={onClose} onConfirm={onConfirm} milestoneIndex={0} />
    );
    fireEvent.change(screen.getByTestId("deliverable-attach-modal-note"), {
      target: { value: "x" },
    });
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-confirm"));
    expect(await screen.findByText("boom")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("cancels", () => {
    const onClose = vi.fn();
    render(<DeliverableAttachModal isOpen onClose={onClose} milestoneIndex={0} />);
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  // Issue #1052: the dialog must be operable by keyboard alone.
  describe("keyboard interaction (issue #1052)", () => {
    function ModalFlowHarness({ isConfirming = false }: { isConfirming?: boolean }) {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open deliverable modal
          </button>
          <DeliverableAttachModal
            isOpen={open}
            isConfirming={isConfirming}
            onClose={() => setOpen(false)}
            milestoneIndex={0}
          />
        </>
      );
    }

    it("focuses the dialog on open, closes on Escape, and restores focus to the opener", async () => {
      const user = userEvent.setup();
      render(<ModalFlowHarness />);
      const opener = screen.getByRole("button", { name: /open deliverable modal/i });
      await user.click(opener);

      const dialog = screen.getByRole("dialog", {
        name: /attach deliverable for milestone 1/i,
      });
      expect(dialog).toBeInTheDocument();
      // Focus moved into the dialog (onto its first control).
      expect(dialog.contains(document.activeElement)).toBe(true);

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // Focus was returned to the element that opened the dialog.
      expect(document.activeElement).toBe(opener);
    });

    it("ignores Escape while the confirm action is in flight", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      render(
        <DeliverableAttachModal isOpen isConfirming={true} onClose={onClose} milestoneIndex={0} />
      );
      await user.keyboard("{Escape}");
      expect(onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("dialog", { name: /attach deliverable for milestone 1/i })
      ).toBeInTheDocument();
    });

    it("keeps Tab and Shift+Tab cycling inside the dialog", async () => {
      const user = userEvent.setup();
      render(<DeliverableAttachModal isOpen onClose={vi.fn()} milestoneIndex={0} />);
      const dialog = screen.getByRole("dialog", {
        name: /attach deliverable for milestone 1/i,
      });
      // Collect all focusable controls in DOM order.
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), textarea:not([disabled])"
        )
      );
      // Initial focus landed on the first control.
      expect(document.activeElement).toBe(focusable[0]);

      // Tab forward through every control then wrap back to the first.
      for (let i = 1; i < focusable.length; i++) {
        await user.tab();
        expect(document.activeElement).toBe(focusable[i]);
      }
      await user.tab();
      expect(document.activeElement).toBe(focusable[0]);

      // Shift+Tab from the first control wraps forward to the last.
      await user.tab({ shift: true });
      expect(document.activeElement).toBe(focusable[focusable.length - 1]);
    });
  });
});

describe("AddEvidenceModal (#820)", () => {
  it("renders nothing while closed", () => {
    render(<AddEvidenceModal isOpen={false} onClose={vi.fn()} milestoneIndex={0} />);
    expect(screen.queryByTestId("add-evidence-modal")).not.toBeInTheDocument();
  });

  it("requires a title", async () => {
    const onConfirm = vi.fn();
    render(<AddEvidenceModal isOpen onClose={vi.fn()} onConfirm={onConfirm} milestoneIndex={0} />);
    fireEvent.click(screen.getByTestId("add-evidence-modal-confirm"));
    expect(await screen.findByText("Please give the evidence a title.")).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("hashes the evidence, confirms and closes", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<AddEvidenceModal isOpen onClose={onClose} onConfirm={onConfirm} milestoneIndex={0} />);
    fireEvent.change(screen.getByPlaceholderText(/Deployment logs/), { target: { value: "Logs" } });
    fireEvent.change(screen.getByTestId("add-evidence-modal-description"), {
      target: { value: "proof" },
    });
    fireEvent.click(screen.getByTestId("add-evidence-modal-confirm"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [hash, payload] = onConfirm.mock.calls[0];
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(payload).toMatchObject({ title: "Logs", description: "proof" });
  });

  it("shows the error when confirming fails and cancels", async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error("nope"));
    const onClose = vi.fn();
    render(<AddEvidenceModal isOpen onClose={onClose} onConfirm={onConfirm} milestoneIndex={0} />);
    fireEvent.change(screen.getByPlaceholderText(/Deployment logs/), { target: { value: "Logs" } });
    fireEvent.click(screen.getByTestId("add-evidence-modal-confirm"));
    expect(await screen.findByText("nope")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("add-evidence-modal-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Issue #1053: the dialog must be operable by keyboard alone.
  describe("keyboard interaction (issue #1053)", () => {
    function ModalFlowHarness({ isConfirming = false }: { isConfirming?: boolean }) {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open evidence modal
          </button>
          <AddEvidenceModal
            isOpen={open}
            isConfirming={isConfirming}
            onClose={() => setOpen(false)}
            milestoneIndex={0}
          />
        </>
      );
    }

    it("focuses the dialog on open, closes on Escape, and restores focus to the opener", async () => {
      const user = userEvent.setup();
      render(<ModalFlowHarness />);
      const opener = screen.getByRole("button", { name: /open evidence modal/i });
      await user.click(opener);

      const dialog = screen.getByRole("dialog", {
        name: /add evidence to milestone 1 dispute/i,
      });
      expect(dialog).toBeInTheDocument();
      // Focus moved into the dialog (onto its first control).
      expect(dialog.contains(document.activeElement)).toBe(true);

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // Focus was returned to the element that opened the dialog.
      expect(document.activeElement).toBe(opener);
    });

    it("ignores Escape while the confirm action is in flight", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      render(<AddEvidenceModal isOpen isConfirming={true} onClose={onClose} milestoneIndex={0} />);
      await user.keyboard("{Escape}");
      expect(onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("dialog", { name: /add evidence to milestone 1 dispute/i })
      ).toBeInTheDocument();
    });

    it("keeps Tab and Shift+Tab cycling inside the dialog", async () => {
      const user = userEvent.setup();
      render(<AddEvidenceModal isOpen onClose={vi.fn()} milestoneIndex={0} />);
      const dialog = screen.getByRole("dialog", {
        name: /add evidence to milestone 1 dispute/i,
      });
      // Collect all focusable controls in DOM order.
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), textarea:not([disabled])"
        )
      );
      // Initial focus landed on the first control.
      expect(document.activeElement).toBe(focusable[0]);

      // Tab forward through every control then wrap back to the first.
      for (let i = 1; i < focusable.length; i++) {
        await user.tab();
        expect(document.activeElement).toBe(focusable[i]);
      }
      await user.tab();
      expect(document.activeElement).toBe(focusable[0]);

      // Shift+Tab from the first control wraps forward to the last.
      await user.tab({ shift: true });
      expect(document.activeElement).toBe(focusable[focusable.length - 1]);
    });
  });
});
