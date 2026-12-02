import * as p from '@clack/prompts';
import type { GateId } from '@sprintforge/core';
import type { GateDecision, Interaction, Question } from '@sprintforge/orchestrator';
import pc from 'picocolors';

const OTHER = '__other__';

/** Terminal prompts for agent questions and gate decisions (@clack/prompts). */
export class TerminalInteraction implements Interaction {
  async ask(questions: readonly Question[]): Promise<Record<string, string>> {
    const answers: Record<string, string> = {};
    p.log.step(pc.bold(`${String(questions.length)} question(s) from the team`));
    for (const q of questions) {
      const answer = await askOne(q);
      if (answer !== null) answers[q.id] = answer;
    }
    return answers;
  }

  async decideGate(gate: GateId, summary: string): Promise<GateDecision> {
    p.note(summary, pc.cyan(`Gate ${gate}`));
    const choice = await p.select<GateDecision>({
      message: `Decision for ${gate}?`,
      options: [
        { value: 'approve', label: 'Approve', hint: 'freeze the baseline and continue' },
        { value: 'request_changes', label: 'Request changes', hint: 'opens a change request' },
        { value: 'pause', label: 'Pause', hint: 'decide later with "sprintforge resume"' },
      ],
    });
    return p.isCancel(choice) ? 'pause' : choice;
  }

  info(message: string): void {
    p.log.info(message);
  }
}

async function askOne(q: Question): Promise<string | null> {
  const tag = pc.dim(`[${q.agent} ${q.id}]`);
  const message = `${tag} ${q.question}`;
  if (q.options.length > 0) {
    const choice = await p.select<string>({
      message,
      options: [
        ...q.options.map((o) => ({ value: o, label: o })),
        { value: OTHER, label: 'Something else…' },
      ],
    });
    if (p.isCancel(choice)) return null;
    if (choice !== OTHER) return choice;
  }
  const text = await p.text({ message, placeholder: 'leave empty to let SprintForge assume' });
  return p.isCancel(text) || text.trim() === '' ? null : text.trim();
}
