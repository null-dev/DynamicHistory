# DynamicHistory 2.18.0 — Firefox maintenance build

## Filtering and reliability
- Exact, normalized hostname matching; explicit full-URL mode; safe-domain exceptions take precedence.
- Whole-word, Unicode-aware literal keyword matching by default, with case-sensitive and substring controls.
- Visible page text by default, rather than reparsing the page's raw HTML for every scan. Full-HTML and regex modes remain opt-in.
- Invalid rules and regex timeouts fail closed; oversized keyword scans are reported rather than silently treated as a match.
- Preview-first migration and non-destructive rule tester. Automatic removal is explicitly enabled in settings and applies only to verified current top-level pages, never broad history ranges.
- No deletion on settings edits, tab close, background visits or stale navigation. No duplicate removals during continuous matching for the same tab and URL.

## Interface and persistence
- Modern, keyboard-accessible responsive settings and toolbar popup, with system/light/dark themes, validation and precise status messages.
- Red page outline, title prefix, toolbar badge and optional CSS retained. Indicators clear after a non-match or changed settings and are only shown for confirmed removal.
- Stable extension ID and local settings key; one-time legacy local/sync migration preserves original rule strings. Upgrade does not reset settings. Import and reset require saving explicitly; backups import in preview mode.
- Removed unused jQuery and Moment, Chrome-only onboarding/sandbox code, legacy arbitrary JavaScript injection and hidden custom history rewriting. Existing unsupported legacy values are not erased from storage.

## Compatibility
- Firefox 128+ (Manifest V2). No new production dependencies or network services.
- Firefox internal/restricted pages and non-HTTP(S) URLs cannot be scanned. Whole-word mode and preview-first migration are intentional changes; users may review the matching settings before opting into existing removal functionality.
- Unsigned package for testing only; permanent release installation requires Mozilla signing.
