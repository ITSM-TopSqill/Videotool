/**
 * Queue boundary shared by background workers. Infrastructure-specific queue
 * adapters return a leased job; studios remain responsible for job processing.
 * Cloud Tasks can be added behind this contract without changing studio APIs.
 */
export type LeasedJob<T> = { job: T; leaseToken: string };

export interface JobQueue<T> {
  claim(): Promise<LeasedJob<T> | null>;
  close(): Promise<void>;
}
