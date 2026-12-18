/** Thrown inside an agent when the user stops its job. */
export class JobStoppedError extends Error {
  constructor() {
    super("Stopped by user");
    this.name = "JobStoppedError";
  }
}

export function throwIfStopped(signal?: AbortSignal) {
  if (signal?.aborted) throw new JobStoppedError();
}
