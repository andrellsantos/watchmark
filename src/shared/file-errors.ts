import type { FileState } from '../core/types';

/** FA-7, FA-4: what a failed file call means for the user. A cancelled picker (`AbortError`) is the caller's to ignore. */
export function fileState(e: unknown): FileState {
  switch ((e as { name?: string } | null)?.name) {
    case 'NotFoundError': return 'missing';
    case 'NotReadableError': case 'NoModificationAllowedError': case 'InvalidStateError': return 'locked';
    case 'NotAllowedError': case 'SecurityError': return 'expired';
    default: return 'error';
  }
}
