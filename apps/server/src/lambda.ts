// The API on AWS Lambda, behind a Function URL and CloudFront. Same app as index.ts,
// which listens on a port instead.
import './instrument.js'
import * as Sentry from '@sentry/node'
import awsLambdaFastify from '@fastify/aws-lambda'
import { initializeLogger, logger } from './logger.js'
import { initializeKyselyClient } from './kyselyClient.js'
import { deliverPatientNotices, type PatientNoticeRun } from './booking/patientNotices.js'
import { isScheduledTask, type ScheduledTask } from './scheduledTask.js'
import { buildApiServer } from './server.js'

// Cold start: one logger, one pool, one app, reused by every request this instance serves.
initializeLogger()
await initializeKyselyClient()
const app = await buildApiServer()
// A GraphQL GET carries commas in its query and variables. The library's default splits any
// value with a comma into an array, and Apollo then refuses the request as a repeated parameter.
const proxy = awsLambdaFastify(app, { parseCommaSeparatedQueryParams: false })

await app.ready()

type ProxyArgs = Parameters<typeof proxy>

/** The schedule retries patient notices; every other event is an HTTP request. Logs counts only. */
async function runScheduledTask(context: ProxyArgs[1]) {
    // Stops before the Lambda timeout, so no send is cut off half way.
    const run = await deliverPatientNotices({ remainingMs: () => context.getRemainingTimeInMillis() })
    logger.info('patient notices run', { type: 'patientNotices', ...run })
    return run
}

type ProxyResult = Awaited<ReturnType<typeof proxy>>

export async function handler(
    event: ProxyArgs[0] | ScheduledTask,
    context: ProxyArgs[1]
): Promise<ProxyResult | PatientNoticeRun> {
    try {
        if (isScheduledTask(event)) {
            return await runScheduledTask(context)
        }
        return await proxy(event, context)
    } finally {
        // Lambda freezes the instance after the response, so send pending Sentry events first.
        await Sentry.flush(2000)
    }
}
