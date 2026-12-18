export interface Question {
  id: string;
  text: string;
  author: string;
  upvotes: number;
  pinned: boolean;
  answered: boolean;
  createdAt: string;
}

export interface SummitState {
  questions: Question[];
  upvotedQuestionIds: string[];
}

export function top(a: Question, b: Question): number {
  return b.upvotes - a.upvotes || b.createdAt.localeCompare(a.createdAt);
}
