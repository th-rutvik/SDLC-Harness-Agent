import { describe, expect, it } from 'vitest';

import { slackFromEnv } from './serve-command.js';

describe('slackFromEnv', () => {
  it('is off without a bot token', () => {
    expect(slackFromEnv({})).toBeNull();
  });

  it('prefers Socket Mode, reads approvers, and links the dashboard', () => {
    expect(
      slackFromEnv(
        {
          SLACK_BOT_TOKEN: 'xoxb-1',
          SLACK_CHANNEL_ID: 'C1',
          SLACK_APP_TOKEN: 'xapp-1',
          SLACK_SIGNING_SECRET: 's',
          SLACK_APPROVERS: 'U1, U2,',
        },
        {},
        'http://127.0.0.1:4317',
      ),
    ).toEqual({
      botToken: 'xoxb-1',
      channel: 'C1',
      mode: { kind: 'socket', appToken: 'xapp-1' },
      approvers: ['U1', 'U2'],
      dashboardUrl: 'http://127.0.0.1:4317',
    });
  });

  it('falls back to HTTP mode and to the channel and approvers in config', () => {
    expect(
      slackFromEnv(
        { SLACK_BOT_TOKEN: 'xoxb-1', SLACK_SIGNING_SECRET: 's' },
        { channel: 'C9', approvers: ['U3'] },
      ),
    ).toEqual({
      botToken: 'xoxb-1',
      channel: 'C9',
      mode: { kind: 'http', signingSecret: 's' },
      approvers: ['U3'],
    });
  });

  it('explains what is missing', () => {
    expect(() => slackFromEnv({ SLACK_BOT_TOKEN: 'xoxb-1', SLACK_APP_TOKEN: 'x' })).toThrow(
      /SLACK_CHANNEL_ID/,
    );
    expect(() => slackFromEnv({ SLACK_BOT_TOKEN: 'xoxb-1', SLACK_CHANNEL_ID: 'C1' })).toThrow(
      /SLACK_APP_TOKEN/,
    );
  });
});
