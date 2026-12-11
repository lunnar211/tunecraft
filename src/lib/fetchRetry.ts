// fetch with one automatic retry on a network-level failure.
//
// Why: the first API call after a quiet period can hit a cold
// serverless start and take many seconds; on a phone (especially
// inside an in-app browser) that request can be aborted before
// the answer arrives, which used to surface as "Could not reach
// the song service" even though the service was fine. The retry
// lands on the now-warm function and answers fast. HTTP error
// statuses are NOT retried — they are real answers.
export async function fetchWithRetry(
  input: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return fetch(input, init);
  }
}
