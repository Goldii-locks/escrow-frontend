"use client";

import { useCallback } from "react";

export interface WizardTab {
  id: string;
  label: string;
  helper?: string;
}

export interface WizardTabsProps {
  tabs: WizardTab[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

const buttonClassName =
  "inline-flex items-center justify-center rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border-subtle disabled:hover:bg-surface-field";

/**
 * Wizard navigation implemented as a proper ARIA tablist.
 *
 * - role="tablist" on the container
 * - role="tab" + aria-selected + aria-controls on each button
 * - roving tabindex: 0 on the active tab, -1 on inactive tabs
 * - ArrowRight/ArrowLeft wrap around, Home/End jump to the ends
 * - Each key press moves focus to the newly activated tab and calls onSelect
 * - Other keys do nothing and are not default-prevented
 */
export default function WizardTabs({
  tabs,
  activeId,
  onSelect,
  className = "",
}: WizardTabsProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      const count = tabs.length;
      let nextIndex: number | null = null;
      if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % count;
      if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + count) % count;
      if (e.key === "Home") nextIndex = 0;
      if (e.key === "End") nextIndex = count - 1;
      if (nextIndex !== null) {
        e.preventDefault();
        const nextTab = tabs[nextIndex];
        onSelect(nextTab.id);
        document.getElementById(`wizard-tab-${nextTab.id}`)?.focus();
      }
    },
    [tabs, onSelect],
  );

  return (
    <div
      role="tablist"
      aria-label="Form sections"
      className={`mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 ${className}`}
      data-testid="wizard-step-list"
    >
      {tabs.map((tab, index) => {
        const isActive = activeId === tab.id;
        return (
          <button
            key={tab.id}
            id={`wizard-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`wizard-panel-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`${buttonClassName} flex-col items-start gap-1 border px-4 py-3 text-left ${
              isActive
                ? "border-accent-soft bg-accent/10 text-text-primary shadow-sm"
                : "border-border-subtle bg-surface-card text-text-secondary hover:border-accent-soft hover:bg-surface-card/90"
            }`}
          >
            <span>{tab.label}</span>
            {tab.helper && (
              <span className="text-xs font-normal text-text-muted">
                {tab.helper}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
