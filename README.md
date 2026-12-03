# Swerve and Flip

Swerve and Flip is a daily game made for Reddit. A stick figure hops along a hilly course that is the same for everyone each UTC day. Tap to nudge a spin, hold to build a flip, and land upright to keep moving. Your score is net distance; backward travel counts against you. The daily leaderboard ranks each player’s best run, with faster runs winning ties.

Please do not play while walking or driving.

## How to play

On a phone or with a mouse, press the right half of the game area for FRONT and the left half for BACK. On a keyboard, use the right/left arrows or D/A. A quick press gives a small nudge. Hold for a flip. If you are spinning too far, press the other side to brake. Land upright to continue. Each Reddit account gets three runs per UTC day.

Sharing is optional. The separate **Share score** button posts the fixed score line as a reply from your Reddit account to the game thread’s sticky comment. Sharing is not required to play.

## Privacy

The game stores a Reddit user ID, that player’s daily best score and attempt count, and a daily streak. It also stores the daily leaderboard and game-post IDs needed to operate. Usernames are looked up from Reddit only when the leaderboard is displayed; the app does not store them. Redis entries expire within 14 days, except streak entries, which expire within 30 days. The game does not store free-text profile data or use analytics.

## For moderators

Use the subreddit menu item **Create Swerve and Flip post** to open today’s game post. A scheduled job also creates the daily post at 00:00 UTC. The game needs Redis and the Reddit comment permission listed in `devvit.json`.

## Configure, build and upload

Use Node.js 20 or 22. Install dependencies with `npm install`, verify with `npm run type-check` and `npm run build`, then sign in with `npx devvit login`. Run `npm run dev` to open a Reddit playtest. `npm run deploy` builds and uploads a private app listing. Do not run `devvit publish` unless you deliberately decide to submit the app for public review.

## Reporting a problem

Use Reddit’s report button on any comment and message the subreddit moderators.
# Swerve-and-flip
