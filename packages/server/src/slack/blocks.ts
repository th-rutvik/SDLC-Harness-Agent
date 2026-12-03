import type { GateId } from '@sprintforge/core';

/** Block Kit payloads for gate approvals and sprint summaries (§20.1). Pure functions. */

export const ACTION_APPROVE = 'forge_approve';
export const ACTION_REQUEST_CHANGES = 'forge_request_changes';
export const VIEW_CHANGES = 'forge_changes_modal';
export const FEEDBACK_BLOCK = 'feedback';
export const FEEDBACK_INPUT = 'text';

/** Slack allows 3000 characters in a section's text. */
const MAX_TEXT = 2900;

export function truncate(text: string, max = MAX_TEXT): string {
  return text.length <= max ? text : `${text.slice(0, max - 20)}\n… (truncated)`;
}

const code = (text: string) => '```' + truncate(text.replaceAll('```', "'''")) + '```';

export interface GateMessageContext {
  project: string;
  dashboardUrl?: string;
}

export function gateBlocks(gate: GateId, summary: string, ctx: GateMessageContext) {
  const title = summary.split('\n')[0] ?? `Gate ${gate}`;
  const buttons: Record<string, unknown>[] = [
    {
      type: 'button',
      style: 'primary',
      text: { type: 'plain_text', text: `Approve ${gate}` },
      action_id: ACTION_APPROVE,
      value: gate,
    },
    {
      type: 'button',
      text: { type: 'plain_text', text: 'Request changes' },
      action_id: ACTION_REQUEST_CHANGES,
      value: gate,
    },
  ];
  if (ctx.dashboardUrl)
    buttons.push({
      type: 'button',
      text: { type: 'plain_text', text: 'Open dashboard' },
      url: `${ctx.dashboardUrl}/approvals`,
      action_id: 'forge_open_dashboard',
    });
  return [
    {
      type: 'section',
      text: { type: 'mrkdwn', text: `:raised_hand: *${title}* is waiting for a decision` },
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: code(summary.split('\n').slice(1).join('\n').trim() || title) },
    },
    { type: 'context', elements: [{ type: 'mrkdwn', text: `Project: ${ctx.project}` }] },
    { type: 'actions', block_id: `gate_${gate}`, elements: buttons },
  ];
}

/** Replaces the buttons with who decided, so a gate can't be decided twice from Slack. */
export function decidedBlocks(original: readonly Record<string, unknown>[], outcome: string) {
  return [
    ...original.filter((b) => b.type !== 'actions'),
    { type: 'context', elements: [{ type: 'mrkdwn', text: outcome }] },
  ];
}

export function changesModal(gate: GateId, metadata: { channel: string; ts: string }) {
  return {
    type: 'modal' as const,
    callback_id: VIEW_CHANGES,
    private_metadata: JSON.stringify({ gate, ...metadata }),
    title: { type: 'plain_text' as const, text: `Request changes (${gate})` },
    submit: { type: 'plain_text' as const, text: 'Send' },
    close: { type: 'plain_text' as const, text: 'Cancel' },
    blocks: [
      {
        type: 'input',
        block_id: FEEDBACK_BLOCK,
        label: { type: 'plain_text', text: 'What should change? This becomes a change request.' },
        element: {
          type: 'plain_text_input',
          action_id: FEEDBACK_INPUT,
          multiline: true,
          min_length: 3,
        },
      },
    ],
  };
}

export function sprintSummaryBlocks(sprint: number, summary: string, ctx: GateMessageContext) {
  return [
    {
      type: 'section',
      text: { type: 'mrkdwn', text: `:checkered_flag: *Sprint ${String(sprint)} finished*` },
    },
    { type: 'section', text: { type: 'mrkdwn', text: code(summary) } },
    { type: 'context', elements: [{ type: 'mrkdwn', text: `Project: ${ctx.project}` }] },
  ];
}
