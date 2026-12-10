import type React from 'react';
import { toTitleCaseLive } from './costEngine';

/**
 * Applies live Title Case formatting on input/textarea change while preserving
 * the caret position so mobile and desktop editing mid-word stays fluid.
 */
export function onTitleCaseChange(
  e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  apply: (formatted: string) => void
): void {
  const el = e.target;
  const raw = el.value;
  const selStart = el.selectionStart;
  const selEnd = el.selectionEnd;
  const formatted = toTitleCaseLive(raw);
  apply(formatted);
  if (formatted !== raw && selStart !== null && selEnd !== null) {
    requestAnimationFrame(() => {
      try {
        if (document.activeElement === el) {
          el.setSelectionRange(selStart, selEnd);
        }
      } catch {
        // Ignore selection errors on unsupported input types
      }
    });
  }
}
