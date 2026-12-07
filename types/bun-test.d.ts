declare module "bun:test" {
  interface Matchers {
    toBe(expected: unknown): void
    toEqual(expected: unknown): void
    toThrow(expected?: string | RegExp): void
    toHaveLength(expected: number): void
    toBeInstanceOf(expected: unknown): void
    toBeDefined(): void
  }

  interface Expectation extends Matchers {
    not: Matchers
    rejects: Matchers
  }

  export function expect(value: unknown): Expectation
  export function describe(name: string, fn: () => void): void
  export function test(name: string, fn: () => void | Promise<void>): void
}
