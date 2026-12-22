# Changelog

All notable changes to Watchmark, newest first.
- The format is based on [Keep a Changelog](https://keepachangelog.com).
- Versions follow `public/manifest.json`.
- Each entry cites the requirement IDs from `requirements.md` it touches (for example `MD-4`, `WR-5`, `D-07`).

## [Unreleased]

Planning only: no extension code yet.

### Added
- `requirements.md` is the living source of truth. It holds:
  - the brief `design/initial-requirements.md` (Claude Design, 2026-12-22), with the brief's IDs kept and the acceptance checks numbered AC-1 to AC-16 (D-03);
  - §0 Requirement history;
  - §14 Decisions D-01 to D-16;
  - §15 Test coverage and status, where every requirement is `Planned`;
  - §16 Open and unverified items.
- The implementation plan `docs/superpowers/plans/2026-12-22-watchmark-v1.md`. It has 17 tasks in the brief's §12 order, starting with the file-access and YouTube-selector spike, which is a gate (D-16).
- The file-access and YouTube-selector spike (D-16). The throwaway spike extension in `spike/` is local and not committed. `docs/spike-report.md` is the report template for FA-1 to FA-6 and YT-7, still to be filled in.
- `README.md`, with the technical overview and how to build, test and load the extension, and `CLAUDE.md`, with the project instructions for Claude Code.

### Changed
- NM-1: the extension is named **Watchmark**, with only the W in upper case, instead of the brief's "WatchMark". This applies in Chrome, in the UI text (the WR-8 toasts now read "Marked in Watchmark only" and "Unmarked in Watchmark only") and in the docs. The screens still show "WatchMark" (§11).
