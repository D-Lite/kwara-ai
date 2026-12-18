export interface Question {
  id: string;
  text: string;
  author: string;
  upvotes: number;
  pinned: boolean;
  answered: boolean;
  createdAt: string;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  isOpen: boolean;
  createdAt: string;
}

export interface SummitState {
  questions: Question[];
  activePoll: Poll | null;
  upvotedQuestionIds: string[];
  votedPollOptions: Record<string, string>;
}

export interface HostState {
  questions: Question[];
  polls: Poll[];
}

export function percentages(counts: number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((count) => 100 * count / total);
  const rounded = exact.map(Math.floor);
  const remaining = 100 - rounded.reduce((sum, count) => sum + count, 0);
  const order = exact.map((value, index) => ({ index, fraction: value - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { index } of order.slice(0, remaining)) rounded[index]++;
  return rounded;
}

export function top(a: Question, b: Question): number {
  return b.upvotes - a.upvotes || b.createdAt.localeCompare(a.createdAt);
}
