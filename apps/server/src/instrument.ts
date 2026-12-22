// This file MUST be imported before any other module so Sentry can
// instrument node built-ins (http, etc.) before they are required.
import * as Sentry from '@sentry/node'
import { envVariables } from '../utils/environmentVariables.js'
import { withoutRequestData } from './sentryEvent.js'

const dsn = envVariables.sentryDsn()

if (dsn) {
    Sentry.init({
        dsn,
        environment: envVariables.sentryEnvironment(),
        tracesSampleRate: envVariables.sentryTracesSampleRate(),
        sendDefaultPii: false,
        // A request body is a GraphQL document with its variables, and a GET URL can carry the
        // same. Neither goes to Sentry. Filter in these hooks, not with `dataCollection`: setting
        // that option at all turns on every collection default that sendDefaultPii keeps off.
        beforeSend: withoutRequestData,
        beforeSendTransaction: withoutRequestData
    })
    // eslint-disable-next-line no-console
    console.log('🛰️  Sentry initialized')
} else {
    // eslint-disable-next-line no-console
    console.log('🛰️  Sentry DSN not set — skipping Sentry initialization')
}
