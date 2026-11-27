import type { WidgetScope } from "./widget.ts";

export interface Pipeline<I, O> {
  safeParse(
    input: unknown,
  ): { success: true; data: O } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  readonly _input?: I;
}

function run<O>(name: string, pipeline: Pipeline<unknown, O>, input: unknown): O {
  const result = pipeline.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.map(String).join(".") : "(data)"}: ${i.message}`)
    .join("; ");
  throw new Error(`The ${name} view got data it can't show. ${issues}`);
}

export const view =
  <I, O>(name: string, pipeline: Pipeline<I, O>) =>
  (data: I): O =>
    run(name, pipeline as Pipeline<unknown, O>, data);

export const viewWith =
  <I, O>(name: string, pipeline: Pipeline<{ data: I; scope: WidgetScope }, O>) =>
  (data: I, scope: WidgetScope): O =>
    run(name, pipeline as Pipeline<unknown, O>, { data, scope });
