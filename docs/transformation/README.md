# Transformation tracking — provenance and limitations

`upstream-snapshots/` preserves the product-transformation branch documents as historical input, not as proof of current completion. Imported from:

The snapshot checklist (`frontend-CHECKLIST.md`) was merged into the single [`docs/CHECKLIST.md`](../CHECKLIST.md) (section 21 maps every old ID) and removed; it remains in Git history. References to `CHECKLIST.md` inside the snapshots now mean that file.

- `LibraryUI` commit `10d0871bfda1de9801ab71ad097dd4ce2fa55df9`: audit, checklist, decisions and progress.
- `libraryBk` commit `3a4f963e363bff72b7bf04b8abb45b6afe0711c8`: audit. Its checklist, decisions and progress have the same Git blob IDs as the frontend copies, so those are stored once.

These files include claims about earlier test runs. They have not all been independently verified in this change. Open/checked status is not a certification. See `../engineering/current-status.md` and the current PR checks for evidence and remaining release gates. The source branches have not been merged or deleted by importing these snapshots. The frontend branch's localized-controls browser-test change was separately reviewed and adapted into the current branch; it still needs this branch's CI result.
