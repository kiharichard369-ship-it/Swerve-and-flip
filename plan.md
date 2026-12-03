# Swerve and Flip — implementation plan

## Product and implementation

Build a daily, ranked, tap-controlled stick-figure game as a Devvit Web interactive post. The client runs the same deterministic TypeScript simulation that the Hono server replays from timestamped press/release inputs. Easy accepts nearly any landing angle (170° tolerance) and uses almost no wind (0.1×); Hard is also very forgiving (100° tolerance, 0.4× wind); Nightmare remains unchanged (25° tolerance, 1.3× wind). Hard retains the legacy Redis score keys, while receipts from the old Hard physics replay against their original 45°/standard-wind rules. Reddit identity is required for score submission; Redis stores user IDs, mode-specific daily bests and leaderboards, one daily run count shared across modes, streak, and post IDs with bounded expiry. Only the first three submitted runs per user per UTC day, counted globally across modes, receive server-issued, one-use receipts bound to both difficulty and verified result summary. Sharing remains a separate opt-in action that submits a fixed score line as a reply to the daily sticky comment.

The game uses a fixed 800×450 logical canvas, 60 Hz simulation, daily UTC-seeded hills and wind, unlimited attempts, a first-three-run global share allowance, separate Easy/Hard/Nightmare ranked leaderboards, a first-run tutorial plus a repeatable How to Play guide, one result card and a leaderboard view. Daily posts receive **Daily Challenge** flair. The leaderboard resolves public Snoovatar URLs transiently and shows streak milestones. The codebase follows the requested shared/client/server separation and uses the official Devvit Vite plugin to emit `dist/client` and the CommonJS server bundle in `dist/server`.

## Project structure

- `devvit.json`: Devvit post entry, server, minimal permissions, scheduler, deletion trigger and moderator menu.
- `src/shared/sim.ts` and `difficulty.ts`: deterministic simulation, Easy/Hard/Nightmare landing and wind rules, arena generation, replay validation and rank key.
- `src/server/keys.ts`: UTC date, mode-specific leaderboard/best keys, and shared run/receipt key and TTL helpers.
- `src/server/routes/api.ts`: authenticated initialization, unlimited server-authoritative submission, leaderboard profiles, and one-use receipt-verified explicit sharing.
- `src/server/routes/internal.ts`: scheduled/moderator post creation and idempotent post-delete cleanup.
- `src/server/index.ts`: Hono server route mounting and Devvit listener.
- `src/client/`: responsive canvas, accessible menu controls, visual-only animation rig, first-run tutorial and repeatable How to Play guide, eligibility-aware result card and avatar/streak leaderboard.
- `test/`: reference simulation parity and balance checks.

## Design

The supplied brief is the visual reference. The chosen direction is a dusk-course arcade illustration: deep indigo and warm violet sky, a soft sun, luminous white stick figure, orange scarf and restrained green terrain. High-contrast dark panels keep UI legible over the scene. The frame stays wide and uncluttered; menu and result details are compact overlays rather than a dashboard grid.

Core principles: readable movement at a glance; playful but calm motion; accessible contrast and large controls; a consistent character and palette across play, result and leaderboard.

Signature motifs are the orange scarf, fine trail arcs during fast spins, and small meter markers embedded in the hilly ground. Motion uses fixed-step simulation with interpolated drawing; the character rig adds eased crouch/tuck poses, a damped landing rebound, a trailing scarf, dust and a non-gameplay spin trail. The title mark uses a custom drawn double-chevron/slope motif beside the live text “Swerve and Flip.”

Brand essence: a quick daily flip challenge for Reddit communities, with one shared course and a score verified by replay; lively, nimble, fair. Voice is concise and encouraging: “Find your landing.” “Tap to steer. Hold to spin.”

## Constraints

No third-party images, fonts, audio, external links, analytics, AI calls, free-text publishing, payments or additional Reddit scopes. Public Snoovatar URLs supplied by Reddit are displayed with an initials fallback and are not persisted. Do not publish the app for review. Upload and playtest only if Reddit authentication becomes available. The share action is manual and separate from gameplay. The app README includes privacy, setup, reporting and the walking/driving warning.
