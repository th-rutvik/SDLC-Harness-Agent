# Slack approvals

`sprintforge serve` can post to a Slack channel whenever a gate (G1–G6) waits for a decision, with **Approve** and **Request changes** buttons, and post a summary when each sprint finishes. Request changes opens a short form; what you write becomes a change request, and the gate is shown again after the change.

## 1. Create the Slack app

At <https://api.slack.com/apps>, choose **Create New App → From an app manifest**, pick your workspace and paste:

```yaml
display_information:
  name: SprintForge
  description: Gate approvals and sprint summaries from SprintForge
features:
  bot_user:
    display_name: SprintForge
    always_online: false
oauth_config:
  scopes:
    bot:
      - chat:write
settings:
  interactivity:
    is_enabled: true
  socket_mode_enabled: true
```

Then:

1. **Install to Workspace** and copy the **Bot User OAuth Token** (`xoxb-…`).
2. Under **Basic Information → App-Level Tokens**, create a token with the `connections:write` scope and copy it (`xapp-…`).
3. Invite the bot to your channel (`/invite @SprintForge`) and copy the channel ID (channel details → bottom of the About tab).

## 2. Configure SprintForge

Set these in your environment (or `.env`; never commit it):

```sh
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...        # Socket Mode
SLACK_CHANNEL_ID=C0123456789
SLACK_APPROVERS=U012ABC,U034DEF  # optional, see below
```

Then run `sprintforge serve`. It prints `Slack approvals: on`.

The channel and approvers can also live in `.forge/config.json`, under `integrations.slack` (`{ "channel": "C0123456789", "approvers": ["U012ABC"] }`). Tokens are only read from the environment.

## Who can approve

By default anyone who can click the buttons in the channel can decide a gate. Set `SLACK_APPROVERS` to a list of Slack user IDs to limit it. Anyone else gets a private "not on the approver list" reply and nothing changes. The decision is logged with `by: slack:<user>`, so the event log shows who approved what.

Each message's buttons are replaced by "approved by …" once a decision is made. A click on a gate that is no longer waiting (for example, already approved from the dashboard) gets a private explanation instead.

## Socket Mode or HTTP

**Socket Mode** (above) is the default and works on a laptop: the server opens an outbound connection to Slack, so no public URL is needed.

To use **HTTP** instead, turn Socket Mode off in the app settings, set **Interactivity → Request URL** to `https://<your-public-host>/slack/events`, and set `SLACK_SIGNING_SECRET` (Basic Information → App Credentials) instead of `SLACK_APP_TOKEN`. Every request on that route must carry a valid Slack signature from the last five minutes. The route sits outside `/api`, so `SPRINTFORGE_SERVER_TOKEN` doesn't apply to it. A server that listens beyond 127.0.0.1 still needs `SPRINTFORGE_SERVER_TOKEN` for the dashboard and API.
