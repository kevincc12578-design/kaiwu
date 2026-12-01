export function createHash(_algorithm: string): never {
  throw new Error('node:crypto createHash is server-only and unavailable in the browser bundle.');
}
