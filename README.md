# Swerve and Flip

Swerve and Flip is a daily game made for Reddit. A stick figure hops along a hilly course that is the same for everyone each UTC day. Tap to nudge a spin, hold to build a flip, and land upright to keep moving. Your score is net distance; backward travel counts against you. Choose Easy, Hard or Nightmare; each mode has its own daily best and leaderboard, with faster runs winning ties.

Please do not play while walking or driving.

## How to play

Choose **Easy**, **Hard** or **Nightmare** in the menu, then choose **Start run**. Easy accepts most landing angles and has minimal wind, so landing upright is much more forgiving. Hard now uses the former Easy rules: a generous landing window and calmer wind. Nightmare is unchanged, with the narrowest landing window and strongest wind. The first time you play, an on-screen tutorial explains the controls before the run begins. You can reopen the same guide any time with **How to Play** on the menu.

On a phone or with a mouse, press the right half of the game area for FRONT and the left half for BACK. On a keyboard, use the right/left arrows or D/A. A quick tap gives a small nudge. Hold to build a flip. If you are spinning too far, press the opposite side to brake. Land upright to keep moving and travel as far as you can. Runs are unlimited. Only the first three submitted runs per Reddit account per UTC day are eligible for score sharing, shared across all difficulty modes.

The HUD shows your distance and flips. When a run ends, its result card shows your selected mode, score, globally numbered daily run, mode-specific best and rank, streak and share eligibility. Sharing is optional. The separate **Share score** button appears only for an eligible run and posts a fixed score line from your Reddit account as a reply to the game thread’s sticky comment. You can keep playing after your first three runs, in any mode; later runs simply have no score-comment button. **Save image** saves a result card. Daily posts use the **Daily Challenge** flair, and the mode-specific leaderboard can show Reddit Snoovatars and streak milestones when available.

## Privacy

The game stores a Reddit user ID, that player’s mode-specific daily best scores, a single daily run count shared across modes, and a daily streak. It also stores the separate daily leaderboards and game-post IDs needed to operate. For the first three submitted runs across all modes, a temporary one-use sharing receipt stores a random token, mode and compact verified result summary; receipts expire no later than 14 days after that UTC day begins. The game does not store raw input logs or avatar URLs. Usernames and public Snoovatar URLs are looked up from Reddit only when the leaderboard is displayed; the app does not store them. Other Redis entries expire within 14 days, except streak entries, which expire within 30 days. The game does not store free-text profile data or use analytics.

## For moderators

Use the subreddit menu item **Create Swerve and Flip post** to open today’s game post. A scheduled job also creates the daily post at 00:00 UTC with **Daily Challenge** flair and a sticky comment. The game needs Redis and the Reddit comment permission listed in `devvit.json`.

## Configure, build and upload

Use Node.js 20 or 22. Install dependencies with `npm install`, verify with `npm run type-check`, `npm run test:sim`, `npm run test:difficulty`, `npm run test:share`, `npm run test:balance` and `npm run build`, then sign in with `npx devvit login`. Run `npm run dev` to open a Reddit playtest. `npm run deploy` builds and uploads a private app listing. Do not run `devvit publish`; public app publication is out of scope.

## Reporting a problem

Use Reddit’s report button on any comment and message the subreddit moderators.
