# Private exam content and isolated staging

The release preview uses the synthetic set in src/core/practice.js. It cannot read or write school records. The assessed adapter uses a fresh, restricted workbook with immutable version snapshots. The older workbook is incompatible. Never run setup in it.

## Update questions without rebuilding the game

1. Provide Codex the three question groups, format, points, solutions, tolerances, passing percentage and total duration through an approved private channel. Do not supply student submissions or credentials. Use synthetic content in this release review.
2. Use the shape in src/core/practice.js as plain JSON. Save private input outside Git as a .exam.json file. Use a new version for each change. Run `npm run exam -- /private/path/set.exam.json`. This validates the whole set and writes a compact file in the ignored .private folder. Keep this file and its keys private. Do not put it under public/ or attach it to a PR.
3. In a restricted staging workbook paste that single line into column A of a **new** Sets row. Select it, then choose Save Salman → Activate selected question set. The script validates again and saves a snapshot in C. Test through an isolated assessed instance with synthetic accounts. Inspect public responses for accidental answer data.
4. New sessions use the selected version. Existing sessions pin their original row. Roll back by selecting a previous published row and activating it. Never sort, delete, move or edit snapshot rows. Protect B and C from edits. The content operation does not touch Responses.

## Format

- A unique version and field IDs start with an ASCII letter and contain 3–48 letters, digits, underscores or hyphens. Supply title, seconds (60–7200) and exactly three ordered quests with sites 1, 2, 3.
- Each quest has prompt, mode (auto, hybrid or manual), pass (1–100) and fields. Each enabled field requires an id, type and label. Optional unit, limit (1–5000, default 500), points (1–100) and enabled flag. Maximum 40 fields, 12,000 combined declared characters per quest, 40,000 serialized characters per set.
- For mcq use 2–8 distinct nonempty strings in options. correct is the exact choice text. For number use numeric correct and optional nonnegative tolerance. Zero is valid. Text and textarea require review. Every enabled response is required.
- Auto uses weighted objective scores. Hybrid checks the objective threshold first and waits for review on passing. Manual routes all valid submissions to review. Enter feedback in Responses column I, select the matching row and use the approve or return menu item. Reload the row before deciding. Revision checks prevent duplicate advancement.

## Staging adapter

Run `npm run sheets` to generate .private/Rescue.gs from the same tested rules and the service template. Use only a fresh spreadsheet with one empty tab, restricted to trusted examiners. In its bound Apps Script project paste the generated bundle, set RESCUE_SECRET in script properties through the approved secret manager, run initializeRescue once and refresh. Activate the first synthetic set. Configure a versioned web app executing as the authorized service owner with the least access compatible with the proxy. No Google URLs or credentials belong in client variables.

An independently isolated assessed host must use VITE_GAME_MODE=assessed at build time and server-only RESCUE_SCRIPT_URL and RESCUE_SECRET. The release branch only enables the gateway in the Netlify production context, so use a separate staging project with its own synthetic credentials for integration certification. Do not point the release preview at a real backend. The new Apps Script has not been installed on any live workbook.

The HttpOnly session is anonymous, expires after eight hours and uses the response row as a lookup. Protect every response column from sorting and restrict sheet access. No browser-only workflow verifies identity or physical movement for formal exams. Use institutional identity and a separate integrity review before high-stakes use. Delete or anonymize expired data under an approved retention policy without moving active rows.
