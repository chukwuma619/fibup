import {
  MockProvider,
  type VerifyRecipientRequest,
  type VerifyRecipientResult,
} from "@workspace/providers"

const verifier = new MockProvider()

export async function verifyRecipientSandbox(
  request: VerifyRecipientRequest
): Promise<VerifyRecipientResult> {
  return verifier.verifyRecipient(request)
}
