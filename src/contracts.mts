export interface Problem {
  readonly id: string;
  readonly family: string;
  readonly prompt: string;
  readonly references: readonly string[];
}

export interface Context {
  readonly task: Problem;
  ask(role: string, prompt: string): Promise<string>;
  check(answer: string): string; // empty iff all development checks pass
  remaining(): { calls: number; ms: number; tokens: number; active: number };
  record(event: string, detail: unknown): void;
}

export type Strategy = (ctx: Context) => Promise<string>;
