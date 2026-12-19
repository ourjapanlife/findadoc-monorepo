/**
 * The input the EventBridge schedule sends the API function (FindadocApi). A Function URL
 * request always has the HTTP event shape, so a request cannot pass for this.
 */
export const PATIENT_NOTICES_TASK = 'deliverPatientNotices'

export type ScheduledTask = { findadocTask: typeof PATIENT_NOTICES_TASK }

export function isScheduledTask(event: unknown): event is ScheduledTask {
    return typeof event === 'object'
        && event !== null
        && !('requestContext' in event)
        && (event as Record<string, unknown>).findadocTask === PATIENT_NOTICES_TASK
}
