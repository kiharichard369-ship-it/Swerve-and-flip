# Official platform references

The project was checked against Reddit Devvit documentation current for the 0.15 line.

- [Devvit Rules](https://developers.reddit.com/docs/devvit_rules): privacy and data minimization, user action consent, score comments as the user in reply to a sticky comment, and deletion cleanup requirements.
- [Devvit Web overview](https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_overview): webview client, server endpoints, configuration, limits and no client external requests.
- [Devvit Web configuration](https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_configuration): post entrypoints, CommonJS server output, permissions, `/internal/` triggers, menu locations and scheduler configuration.
- [Devvit Vite plugin](https://developers.reddit.com/docs/guides/tools/vite): official Vite plugin, dual client/server output, server bundle path, and build/watch behavior.
- [Devvit Redis](https://developers.reddit.com/docs/capabilities/server/redis): Redis command signatures, sorted sets, hashes, atomic increment and expirations.
- [Devvit Reddit API](https://developers.reddit.com/docs/capabilities/server/reddit-api): custom post/comment APIs and Reddit identity.
- [User Actions](https://developers.reddit.com/docs/capabilities/server/userActions): user consent, `runAs: 'USER'`, separate score-share control and reply-to-sticky pattern.
- [Scheduler](https://developers.reddit.com/docs/capabilities/server/scheduler): recurring cron task declarations and `/internal/` endpoints.
- [Triggers](https://developers.reddit.com/docs/capabilities/server/triggers): event-trigger declarations and handlers.
- [Trigger Event Catalog](https://developers.reddit.com/docs/capabilities/server/trigger-events): `onPostDelete` carries the full `postId`, and event delivery may repeat, so cleanup must be idempotent.
- [Devvit CLI](https://developers.reddit.com/docs/guides/tools/devvit_cli): `devvit login`, `whoami`, `upload` and `playtest` behavior.
- [Playtest](https://developers.reddit.com/docs/guides/tools/playtest): private test subreddit requirements and playtest flow.

Current implementation adjustments: `submitCustomPost` is supplied `subredditName`, `entry: "default"` and `flairText: "Daily Challenge"`. The post-delete trigger tombstones the UTC day and deletes the participant index, post-linked run data and one-use receipt hashes. The app disables broad HTTP permission, uses Redis and the existing Reddit comment user-action permission, and keeps user score sharing separate from play.

The [Redis guide's Shared state and Transactions sections](https://developers.reddit.com/docs/capabilities/server/redis) specifically recommend `WATCH`/`MULTI`/`EXEC` when a read/check/write must remain consistent under concurrent requests. The game uses that transaction pattern to update a user's best score and its leaderboard entry together.

## Reddit-native feature implementation notes

- [Devvit FAQ](https://developers.reddit.com/docs/guides/faq): create posts with `flairId` or `flairText`; fetch public Snoovatar URLs with `reddit.getSnoovatarUrl(username)` or `user.getSnoovatarUrl()`; Reddit-hosted image URLs are supported; absent avatars need a fallback.
- [CommonSubmitPostOptions](https://developers.reddit.com/docs/api/redditapi/models/type-aliases/CommonSubmitPostOptions): `flairId` applies a subreddit flair template and `flairText` applies flair text to a new post.
- [User API](https://developers.reddit.com/docs/api/redditapi/models/classes/User): `getSnoovatarUrl()` resolves to a public image URL or `undefined`, and may throw if an account is unavailable.
- [User Actions](https://developers.reddit.com/docs/capabilities/server/userActions): score comments require a clear, separate, explicit user action; submit them as the user in reply to the sticky comment.
- [Devvit Rules](https://developers.reddit.com/docs/devvit_rules): minimize stored Reddit data, honor deletion, and keep user actions transparent and opt-in.

Implementation choices: assign the descriptive `Daily Challenge` flair when creating each daily game post; render public Snoovatar URLs on leaderboard rows only when Reddit returns a valid supported URL, with initials as fallback and no persistent avatar storage; retain explicit opt-in score comments as replies to the sticky comment; and show 3-, 7-, and 30-day streak milestone labels without changing user flair or requesting extra permissions.
