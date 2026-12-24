"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { BACKEND_URL } from "@/app/lib/transactions";
import { shortAddress } from "@/app/lib/job_list_summary";

interface ArbiterListItem {
  address: string;
  jobs: number;
  disputesRaised: number;
  disputesResolved: number;
  splits: number;
  lastActiveAt: number;
}

interface ArbitersResponse {
  success: boolean;
  data: {
    arbiters: ArbiterListItem[];
    nextCursor: string | null;
  };
  error?: string;
}

interface ArbiterPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (address: string) => void;
  currentArbiter: string;
  clientAddress: string;
  freelancerAddress: string;
  arbiterError: string;
}

export function ArbiterPickerModal({
  isOpen,
  onClose,
  onSelect,
  currentArbiter,
  clientAddress,
  freelancerAddress,
  arbiterError,
}: ArbiterPickerModalProps) {
  const [arbiters, setArbiters] = useState<ArbiterListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Fetch arbiters when modal opens
  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setLoading(true);
    setError(null);
    setSelectedIndex(0);

    const fetchArbiters = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/arbiters?limit=50`);

        if (!active) return;

        if (res.status === 404) {
          setError("Arbiter directory not available");
          setLoading(false);
          return;
        }

        if (!res.ok) {
          setError(`Failed to load arbiters (${res.status})`);
          setLoading(false);
          return;
        }

        const json = await res.json();

        if (!active) return;

        if (json.success === false) {
          setError(json.error || "Failed to load arbiters");
          setLoading(false);
          return;
        }

        setArbiters(json.data.arbiters || []);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError("Network error");
        setLoading(false);
      }
    };

    fetchArbiters();

    return () => {
      active = false;
    };
  }, [isOpen]);

  // Focus management
  useEffect(() => {
    if (isOpen && listRef.current) {
      // Focus first item after render
      setTimeout(() => {
        itemRefs.current[0]?.focus();
      }, 0);
    }
  }, [isOpen, arbiters.length]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case "Escape":
          onClose();
          break;
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, arbiters.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "Home":
          e.preventDefault();
          setSelectedIndex(0);
          break;
        case "End":
          e.preventDefault();
          setSelectedIndex(arbiters.length - 1);
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          if (arbiters[selectedIndex]) {
            onSelect(arbiters[selectedIndex].address);
            onClose();
          }
          break;
      }
    },
    [isOpen, arbiters, selectedIndex, onClose, onSelect]
  );

  const handleSelect = (address: string) => {
    onSelect(address);
    onClose();
  };

  const isOwnAddress = (address: string) => {
    return address === clientAddress || address === freelancerAddress;
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arbiter-picker-title"
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-md bg-surface-card border border-border-subtle rounded-xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-border-subtle">
          <h2 id="arbiter-picker-title" className="text-lg font-semibold text-text-primary">
            Choose Arbiter from Directory
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary transition"
            aria-label="Close"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="p-4 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <div className="space-y-3" role="status" aria-label="Loading arbiters">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse flex items-center gap-3 p-3 bg-surface-field rounded-lg">
                  <div className="w-10 h-10 bg-surface-raised rounded-full" />
                  <div className="flex-1 space-y-1">
                    <div className="h-4 bg-surface-raised rounded w-1/3" />
                    <div className="h-3 bg-surface-raised rounded w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-6 text-red-400">
              <p>{error}</p>
              <p className="text-sm text-text-muted mt-1">
                You can still enter an arbiter address manually.
              </p>
            </div>
          ) : arbiters.length === 0 ? (
            <div className="text-center py-6 text-text-muted">
              <p>No arbiters found in the directory.</p>
              <p className="text-sm mt-1">You can still enter an arbiter address manually.</p>
            </div>
          ) : (
            <ul className="space-y-2" role="listbox" aria-label="Available arbiters">
              {arbiters.map((arbiter, index) => {
                const isSelected = index === selectedIndex;
                const isCurrent = arbiter.address === currentArbiter;
                const isOwn = isOwnAddress(arbiter.address);
                const lastActive = new Date(arbiter.lastActiveAt * 1000).toLocaleDateString();

                return (
                  <li key={arbiter.address}>
                    <button
                      ref={(el) => (itemRefs.current[index] = el)}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={isOwn}
                      onClick={() => !isOwn && handleSelect(arbiter.address)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      disabled={isOwn}
                      className={`w-full text-left p-3 rounded-lg border transition ${
                        isSelected
                          ? "bg-accent/10 border-accent-soft ring-1 ring-accent-soft"
                          : "border-border-subtle hover:bg-surface-field/50"
                      } ${isOwn ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm text-text-primary truncate">
                              {shortAddress(arbiter.address)}
                            </span>
                            {isCurrent && (
                              <span className="text-xs px-2 py-0.5 bg-green-900/30 text-green-400 rounded-full">
                                Current
                              </span>
                            )}
                            {isOwn && (
                              <span className="text-xs px-2 py-0.5 bg-red-900/30 text-red-400 rounded-full">
                                Your address
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-3 mt-1 text-xs text-text-muted">
                            <span>
                              Jobs: <span className="text-text-secondary">{arbiter.jobs}</span>
                            </span>
                            <span>
                              Disputes: <span className="text-text-secondary">{arbiter.disputesRaised}</span>
                            </span>
                            <span>
                              Resolved: <span className="text-text-secondary">{arbiter.disputesResolved}</span>
                            </span>
                            {arbiter.splits > 0 && (
                              <span className="text-warning-soft">
                                Splits: {arbiter.splits}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-text-disabled mt-1">
                            Last active: {lastActive}
                          </div>
                        </div>
                        {!isOwn && (
                          <span className="shrink-0 text-accent-soft font-medium">
                            Select
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="px-4 py-3 border-t border-border-subtle bg-surface-field/50">
          <p className="text-xs text-text-muted text-center">
            Press Enter/Space to select, Escape to close. Arrow keys to navigate.
          </p>
        </div>
      </div>
    </div>
  );
}