export interface SemanticContentPayload {
  readonly title: string;
  readonly domain?: string;
  readonly artDirectionThesis?: string;
  readonly narrativeAtoms: Readonly<Record<string, string | number | boolean | Record<string, unknown>>>;
  readonly nodeBriefs: Readonly<Record<string, {
    readonly name: string;
    readonly intent: string;
    readonly dataBindingKey?: string;
    readonly mutable: 'LOCKED' | 'SLOT_ONLY' | 'OPEN';
  }>>;
}
