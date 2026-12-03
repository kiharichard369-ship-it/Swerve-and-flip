# Implementation notes

The project targets Devvit 0.15.6. Current docs confirm the Hono/Vite client-server architecture. `submitCustomPost` now receives `subredditName` and the configured `default` entry. The current Vite plugin bundles the server to CommonJS at `dist/server/index.cjs`.

The current Devvit Rules require data related to a deleted post to be removed. The `onPostDelete` endpoint resolves the stored post-to-day mapping, writes a UTC-day tombstone, then deletes that day’s leaderboard, participant index, run counters, receipts, best scores and post references. Best-score and receipt writes watch the tombstone in Redis transactions, so a submission already in progress cannot restore post-linked data after cleanup begins. Devvit’s server SDK identifies `/internal/` as the prefix for unexposed APIs; the configured trigger, scheduler and moderator menu call these endpoints through Devvit.

The score-share button is separate from gameplay and explicitly identifies that the comment will be posted from the player's Reddit account. The server verifies a one-use receipt, replays the run log and generates a fixed score line, which is posted only as a reply to the sticky comment. There are no free-text inputs, external links, analytics, third-party assets, AI calls or HTTP permission.

No test subreddit is configured in `devvit.json`; `npx devvit playtest` used the private `r/swerveandflip_dev3` community. Private upload of `0.1.0` succeeded, and the CLI reports playtest ready on `v0.1.0.1`. The anonymous browser confirms the community is private; the authenticated-browser attempt timed out, so game interactions inside Reddit remain unverified. A public demo post is not created automatically because the owner must select its destination and approve its exact contents.


## Final review updates

The score-sharing endpoint replays the supplied event log using the run's server-selected daily arena, requires a matching one-use receipt for the authenticated user and date, consumes the receipt atomically, and posts only to the sticky comment. The client retains only the current result's events and token in memory for the explicit share action. Input validation rejects event tuples that are not exactly `[tick, code]`. The moderator menu returns the post permalink as its navigation target.

Vite source maps are disabled for the production build to avoid shipping a large server `.map` file. `npm audit --omit=dev` reported zero production dependency vulnerabilities; the full development tree has six advisories, and the pinned Devvit toolchain's suggested remediation is a major version change, so dependencies were not force-upgraded.

`devvit whoami` confirms the Reddit account is logged in. Private upload and CLI playtest setup completed; the app must remain unpublished, and `devvit publish` was not run. The private playtest link is https://www.reddit.com/r/swerveandflip_dev3/?playtest=swerveandflip. The embedded game itself still needs interaction testing from an approved Reddit account. A public demo post still requires explicit approval of its exact destination and contents. Devvit warned that Node 22.23.4 is outdated and recommends Node 24; the toolchain was not changed during the successful playtest run.


## Unlimited runs, first-three share rule, and Reddit-native engagement


Daily posts receive **Daily Challenge** flair. Leaderboard requests resolve public Snoovatar URLs using Reddit's API and never persist them; missing or unsupported URLs fall back to initials. Result and leaderboard views show 3-, 7-, and 30-day streak milestones. Each submission atomically adds the user ID to a temporary participant index. Post deletion writes a day tombstone, blocks concurrent/future submissions, and removes participant and leaderboard run counters, receipt hashes and best scores. The best-score and receipt transactions also watch that tombstone to reject writes that race with deletion; a moderator-created replacement clears the tombstone after cleanup.

The client submits the date of its displayed course. To handle a run that begins just before midnight and takes the full five-minute simulation cap to finish, the server accepts the previous UTC date only during that five-minute rollover grace; older stale dates are rejected rather than replayed on the wrong arena. Streak updates use the run's date and do not roll a newer streak backward. Two edge cases remain: after a grace-period run, the leaderboard endpoint still displays the current UTC day's board; and a lost submission response is not idempotent, so it may consume an ordinal without returning the eligible share token.

The first-run tutorial, repeatable in-game How to Play guide and standalone `HOW_TO_PLAY.md` now state that play is unlimited and only the first three submitted runs each UTC day can be shared.

Validation for these changes is recorded in `TODO.md` after type-check, simulation, sharing-policy, balance and build tests. The existing Devvit CLI login previously received `permission_denied`, with Reddit reporting account `FantasticSink8894` as banned or suspended and linking to https://www.reddit.com/appeal. No upload or playtest refresh is attempted; the prior private version remains unchanged. No public post or app publication has been made.
