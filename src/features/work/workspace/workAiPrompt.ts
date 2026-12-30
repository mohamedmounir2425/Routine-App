import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';
import { formatDurationLabel } from './workDuration';

export interface TaskAiPromptContext {
  task: LifeTask;
  workstream?: Workstream;
  folder?: WorkFolder;
  project?: LifeProject;
  statusLabel?: string;
  blockedByTasks?: LifeTask[];
  blockingTasks?: LifeTask[];
  attachmentUrls?: Record<string, string | null>;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Formats a task's full context as clean Markdown ready to paste into
 * Cursor, Antigravity, Claude, or any AI code editor.
 */
export function formatTaskForAiPrompt(ctx: TaskAiPromptContext): string {
  const { task, workstream, folder, project, statusLabel, blockedByTasks, blockingTasks, attachmentUrls } = ctx;
  const sections: string[] = [];

  sections.push(`# Task: ${task.title}`);

  // Metadata summary
  const metaLines: string[] = [];
  const locationParts = [workstream?.name, folder?.name, project?.title].filter(Boolean);
  if (locationParts.length > 0) metaLines.push(`- **Location:** ${locationParts.join(' / ')}`);
  if (statusLabel || task.status) metaLines.push(`- **Status:** ${statusLabel ?? task.status}`);
  metaLines.push(`- **Priority:** ${task.priority || 'medium'}`);
  if (task.startDate) metaLines.push(`- **Start date:** ${task.startDate}`);
  if (task.dueDate) metaLines.push(`- **Due date:** ${task.dueDate}`);
  if (task.deadlineAt) metaLines.push(`- **Deadline:** ${task.deadlineAt.slice(0, 10)}`);
  if (task.estimatedMinutes) metaLines.push(`- **Estimate:** ${formatDurationLabel(task.estimatedMinutes)} (${task.estimatedMinutes}m)`);
  if (task.tags && task.tags.length > 0) metaLines.push(`- **Tags:** ${task.tags.map((t) => `#${t}`).join(', ')}`);
  metaLines.push(`- **Task ID:** \`${task.id}\``);
  sections.push(metaLines.join('\n'));

  // Description
  if (task.description?.trim()) {
    sections.push(`## Description\n${task.description.trim()}`);
  }

  // Subtasks
  const subtasks = task.subtasks ?? [];
  if (subtasks.length > 0) {
    const lines = subtasks.map((st) => {
      const extras = [
        st.priority ? `priority: ${st.priority}` : '',
        st.dueDate ? `due: ${st.dueDate}` : '',
      ].filter(Boolean);
      return `- [${st.isCompleted ? 'x' : ' '}] ${st.title}${extras.length > 0 ? ` _(${extras.join(', ')})_` : ''}`;
    });
    sections.push(`## Subtasks\n${lines.join('\n')}`);
  }

  // Checklists
  const checklists = task.checklists ?? [];
  if (checklists.length > 0) {
    const blocks = checklists.map((cl) => {
      const items = (cl.items ?? []).map((it) => `- [${it.isDone ? 'x' : ' '}] ${it.title}`).join('\n');
      return `### ${cl.title}\n${items || '_(empty)_'}`;
    });
    sections.push(`## Checklists\n${blocks.join('\n\n')}`);
  }

  // Dependencies
  if ((blockedByTasks && blockedByTasks.length > 0) || (blockingTasks && blockingTasks.length > 0)) {
    const depLines: string[] = [];
    if (blockedByTasks && blockedByTasks.length > 0) {
      depLines.push('**Waiting on (blocked by):**');
      for (const bt of blockedByTasks) depLines.push(`- ${bt.title} (\`${bt.id}\`)`);
    }
    if (blockingTasks && blockingTasks.length > 0) {
      depLines.push('**Blocking:**');
      for (const bt of blockingTasks) depLines.push(`- ${bt.title} (\`${bt.id}\`)`);
    }
    sections.push(`## Dependencies\n${depLines.join('\n')}`);
  }

  // Project Dev Context (only if any dev field exists)
  if (project) {
    const devLines: string[] = [];
    if (project.repositoryUrl) devLines.push(`- **Repository:** ${project.repositoryUrl}`);
    if (project.branch) devLines.push(`- **Branch:** \`${project.branch}\``);
    if (project.devUrl) devLines.push(`- **Dev URL:** ${project.devUrl}`);
    if (project.apiUrl) devLines.push(`- **API URL:** ${project.apiUrl}`);
    if (project.runCommand) devLines.push(`- **Run command:** \`${project.runCommand}\``);
    if (project.requiresVpn) devLines.push(`- **Requires VPN:** Yes`);
    if (project.setupNotes?.trim()) devLines.push(`\n**Setup notes:**\n${project.setupNotes.trim()}`);
    if (devLines.length > 0) {
      sections.push(`## Project Dev Context\n${devLines.join('\n')}`);
    }
  }

  // Attachments
  const attachments = task.attachments ?? [];
  if (attachments.length > 0) {
    const attLines = attachments.map((att) => {
      const signed = attachmentUrls?.[att.id];
      const meta = `${att.mimeType}, ${formatBytes(att.sizeBytes)}`;
      return signed
        ? `- [${att.name}](${signed}) (${meta})`
        : `- ${att.name} (${meta})`;
    });
    sections.push(`## Attachments\n${attLines.join('\n')}`);
  }

  return sections.join('\n\n').trim();
}

/**
 * Formats multiple selected tasks as one cohesive Markdown bundle for AI editors.
 */
export function formatTasksBulkForAiPrompt(contexts: TaskAiPromptContext[]): string {
  if (contexts.length === 0) return '';
  if (contexts.length === 1) return formatTaskForAiPrompt(contexts[0]);
  const header = `# Selected Tasks (${contexts.length})`;
  const bodies = contexts.map((ctx) => formatTaskForAiPrompt(ctx));
  return `${header}\n\n---\n\n${bodies.join('\n\n---\n\n')}`.trim();
}
