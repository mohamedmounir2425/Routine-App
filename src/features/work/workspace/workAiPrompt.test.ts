import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';
import { formatTaskForAiPrompt, formatTasksBulkForAiPrompt } from './workAiPrompt';

export function runWorkAiPromptTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const ws: Workstream = {
    id: 'ws1',
    name: 'IDSC',
    engagementType: 'full_time',
    color: '#2b7fff',
    sortOrder: 1000,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  const folder: WorkFolder = {
    id: 'f1',
    workstreamId: 'ws1',
    name: 'MES',
    color: '#8b5cf6',
    sortOrder: 1000,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  const project: LifeProject = {
    id: 'p1',
    spaceId: 'work',
    workstreamId: 'ws1',
    folderId: 'f1',
    title: 'Admin Portal',
    status: 'in_progress',
    steps: [],
    createdAt: '2026-01-01',
    repositoryUrl: 'https://github.com/org/admin',
    branch: 'feat/table-ux',
    runCommand: 'npm run dev',
  };
  const task: LifeTask = {
    id: 't1',
    spaceId: 'work',
    title: 'Fix table estimate input',
    description: '• Add smart picker\n• Support Ctrl+Z',
    priority: 'high',
    status: 'IN_PROGRESS',
    isCompleted: false,
    estimatedMinutes: 90,
    dueDate: '2026-12-31',
    tags: ['ui', 'table'],
    subtasks: [{ id: 's1', title: 'Unit tests', isCompleted: true, order: 0 }],
    checklists: [{ id: 'c1', title: 'QA', items: [{ id: 'i1', title: 'Mobile check', isDone: false }] }],
    attachments: [
      {
        id: 'a1',
        name: 'mockup.png',
        storagePath: 'u/t1/mockup.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        createdAt: '2026-12-30',
      },
    ],
    createdAt: '2026-12-30',
  };

  const md = formatTaskForAiPrompt({
    task,
    workstream: ws,
    folder,
    project,
    statusLabel: 'In Progress',
    attachmentUrls: { a1: 'https://example.com/signed' },
  });

  check('workAiPrompt: includes title and hierarchy path', md.includes('# Task: Fix table estimate input') && md.includes('IDSC / MES / Admin Portal'));
  check('workAiPrompt: includes description, subtasks, and checklists', md.includes('## Description') && md.includes('- [x] Unit tests') && md.includes('- [ ] Mobile check'));
  check('workAiPrompt: includes project dev context', md.includes('## Project Dev Context') && md.includes('feat/table-ux') && md.includes('npm run dev'));
  check('workAiPrompt: includes signed attachment link', md.includes('[mockup.png](https://example.com/signed)'));

  const bulkMd = formatTasksBulkForAiPrompt([
    { task, workstream: ws, folder, project, statusLabel: 'In Progress' },
    { task: { ...task, id: 't2', title: 'Add live presence' }, statusLabel: 'To Do' },
  ]);
  check(
    'workAiPrompt: formatTasksBulkForAiPrompt joins multiple tasks with separator',
    bulkMd.includes('# Selected Tasks (2)') &&
      bulkMd.includes('# Task: Fix table estimate input') &&
      bulkMd.includes('\n\n---\n\n') &&
      bulkMd.includes('# Task: Add live presence')
  );

  return results;
}
