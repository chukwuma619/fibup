export function redactSecrets(
  text: string,
  secrets: readonly string[]
): string {
  let redacted = text
  for (const secret of secrets) {
    const trimmed = secret.trim()
    if (trimmed.length < 8) continue
    redacted = redacted.split(trimmed).join("[redacted]")
  }
  return redacted
}
