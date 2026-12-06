# Implementation plan

1. Define original sample entries and SQLite-backed saved-card API, with ID validation and configurable storage path.
2. Build accessible, responsive dark interface with level/type filters, flashcards, flip, navigation, speech and review.
3. Provide a locally hosted illustration and graceful fallback, plus clear sample and speech limitations.
4. Document setup and usage. Test API persistence, validation and filtering-related data integrity; run available checks and smoke-test the server.
5. Support optional S3-compatible per-card images through the local server with bounded timeouts and a bundled fallback; document configuration and object naming.
6. Preserve existing IDs, assign topics, and add original demonstration cards for IT, AI and everyday phrases without importing external definitions.
7. Add topic and set-size controls; filter before limiting, show matching and displayed counts, reset navigation on change, and make the illustration compact.
8. Check topic coverage and ID stability, validate frontend behavior and rebuild/recheck the local Compose services without removing volumes.
9. Implement independently testable shuffled selection with no repeats before pool exhaustion, small-pool handling, explicit repeated sets and new cycles; preserve existing IDs and favorites.
10. Add separate flashcard and writing practice with a writing follow-up, limited authored form exercises, self-assessed versus automatically checked results, mistake review and session completion actions.
11. Test selection, exact-match normalization and session progression; document limitations, run checks and rebuild local Compose without deleting volumes.
12. Serve a dedicated study route and transfer source view, filters, size and mode through tab-scoped storage, with return navigation and clear refresh behavior.
13. Replace study flashcards with a large accessible flip button and compact image on the reverse; keep self-assessment, writing, favorites and results.
14. Extend image fallback to optional bundled per-ID JPEGs after S3 and before the SVG; verify priority, context transfer, interactions and existing persistence, then rebuild Compose.
15. Preserve existing entries and append original vocabulary to exactly 100 words and 100 phrases across IT and everyday topics, with definitions, examples and approximate levels.
16. Distinguish real per-card images from unavailable-image fallback in the UI and API without changing S3 upload precedence; keep all existing image IDs.
17. Validate counts, uniqueness, topic coverage, stable IDs, image presence and fallback; run tests and rebuild Compose with all illustrations.
18. Simplify the collection page without changing existing control IDs or behavior; retain the collection preview, save and image upload.
19. Replace green accents and surfaces with a coherent violet-blue dark palette; create a focused study backdrop with layered, accessible content and responsive styles.
20. Run existing functional tests and focused checks of control availability, CSS layering, responsive layout and contrast; rebuild Compose without deleting volumes.
21. Serve a separate lightweight welcome page at `/`; move collection setup to `/setup` and return there from `/study`, preserving session storage and favorites.
22. Keep direct route access, update navigation tests and documentation, then validate keyboard controls, responsive styles and the running Compose deployment.
23. Replace page navigation with a native modal session overlay above setup; retain `/study` as a direct-entry compatibility route and preserve settings on close.
24. Provide speech in the flashcard session and keep saved cards, flip, writing and results functional. Handle Escape, focus restoration, errors and reduced motion without obscuring controls.
25. Test dialog open, close, direct entry and focus-related semantics, retain existing tests, check mobile CSS and rebuild the running Compose app without removing data.
26. Add 100 original IELTS-oriented B2/C1 word and phrase cards, preserving all previous IDs and marking Speaking, Reading and Writing applicability without presenting the collection as official.
27. Add IELTS topic and accessible skill filter with session/favorite/context support; document limitations and image coverage.
28. Test 300 unique stable IDs, IELTS counts, levels and skill coverage, filter intersection and context restoration; run existing tests and rebuild Compose while preserving volumes.
29. Add a separate image dialog and zoom controls for collection and study, checking S3/bundled availability, handling fallback, Escape, responsive layout and focus without triggering card flips.
30. Test real-image availability, missing and S3 error fallback, zoom opening/closing and preserved study state, then run all checks and rebuild Compose.
31. Verify image rendering and zoom in a real browser, including nested dialogs and missing-image behavior; diagnose coverage separately from rendering.
32. Add optional Commons search and user selection, accept only candidates with complete verified license/creator/source metadata, cache selected files locally and preserve S3 and bundled-image priority.
33. Display attribution wherever a Commons image is shown; test offline, unsafe/incomplete metadata, upload precedence and modal interaction. Add only manually checked relevant prefilled examples and document the actual coverage.
34. Serve a separate saved-collection page with clear navigation, category filters, empty states, audio, available image enlargement, attribution and removal.
35. Start a session from that page using only the explicitly selected saved category and resetting unrelated filters; restore the saved page and category after closing the session.
36. Test favorite isolation, empty states, category filtering, context handoff, audio/image interaction and keyboard-accessible dialogs; rebuild Compose without deleting volumes.
