import { config } from 'dotenv'

console.log(`\n🔌 Loading environment: ${process.env.NODE_ENV}...`)

const dotEnvFileToLoad = process.env.NODE_ENV === 'production' ? './.env.prod' : './.env.dev'

config({ path: dotEnvFileToLoad })

const envVariables = {
    isProduction: () => process.env.NODE_ENV === 'production',
    isTestingEnvironment: () => process.env.TEST_ENABLED === 'true',
    isLocal: () => !envVariables.isProduction(),
    serverHost: () => process.env.SERVER_HOST as string,
    serverPort: () => process.env.SERVER_PORT as string,
    apiURL: () => process.env.API_URL as string,
    websiteURL: () => process.env.WEBSITE_URL as string,
    /** The admin app's origin (admin.findadoc.jp), where moderators open submissions. */
    adminURL: () => process.env.ADMIN_URL,
    /** Find a Doc for Clinics' origin, for a deployed API that is not production. */
    clinicsURL: () => process.env.CLINICS_URL,
    /** Find a Doc Book's origin (book.findadoc.jp), for a deployed API that is not production. */
    bookURL: () => process.env.BOOK_URL,
    /** Our Amplify app ids, comma-separated. The API allows their `main` and `pr-<n>` origins only. */
    amplifyAppIds: (): string[] => (process.env.AMPLIFY_APP_IDS ?? '')
        .split(',')
        .map(id => id.trim())
        .filter(id => id !== ''),
    logLevel: () => process.env.LOG_LEVEL,
    authAuth0APIKey: () => process.env.AUTH_AUTH0_API_KEY as string,
    authAuth0URL: () => process.env.AUTH_AUTH0_URL as string,
    authGithubClientId: () => process.env.AUTH_GITHUB_CLIENT_ID as string,
    authGithubClientSecret: () => process.env.AUTH_GITHUB_CLIENT_SECRET as string,
    googleAPIKey: () => process.env.GOOGLE_API_KEY,
    pgPassword: () => process.env.PGPASSWORD,
    pgUser: () => process.env.PGUSER,
    pgHost: () => process.env.PGHOST,
    dbUrl: () => process.env.DB_URL || process.env.DATABASE_URL,
    pgPort: () => process.env.PGPORT,
    // `pnpm db:prod` sets these for a script it runs: PGHOST is the RDS name the certificate is for,
    // PGHOSTADDR is the local end of the tunnel, and PGSSLROOTCERT is the RDS CA bundle.
    pgHostAddr: () => process.env.PGHOSTADDR,
    pgSslRootCert: () => process.env.PGSSLROOTCERT,
    pgAppName: () => process.env.PGAPPNAME,
    // 'production' only inside `pnpm db:prod`. Scripts then refuse --write without --confirm-production.
    databaseTarget: () => process.env.FINDADOC_DB_TARGET,
    // RDS: sign in with an IAM auth token instead of PGPASSWORD. Implies TLS.
    dbIamAuth: () => process.env.DB_IAM_AUTH === 'true',
    dbSsl: () => process.env.PGSSLMODE === 'require',
    dbPoolMax: () => process.env.DB_POOL_MAX,
    // Sent by CloudFront in x-findadoc-edge. See clientIpFrom in @findadoc/utils.
    edgeSharedSecret: () => process.env.EDGE_SHARED_SECRET,
    pgDatabase: () => process.env.DATABASE_URL,
    sentryDsn: () => process.env.SENTRY_DSN,
    sentryEnvironment: () =>
        process.env.SENTRY_ENVIRONMENT
        ?? (process.env.NODE_ENV === 'production' ? 'production' : 'development'),
    sentryTracesSampleRate: () => {
        const raw = process.env.SENTRY_TRACES_SAMPLE_RATE
        const parsed = raw ? Number(raw) : NaN

        if (!Number.isFinite(parsed)) {
            return process.env.NODE_ENV === 'production' ? 0.1 : 1.0
        }
        return parsed
    },
    /** `s3` uses the uploads bucket. Anything else keeps files in the local API store. */
    storageBackend: () => process.env.STORAGE_BACKEND ?? 'none',
    s3Bucket: () => process.env.S3_BUCKET,
    s3Region: () => process.env.S3_REGION ?? process.env.AWS_REGION ?? 'ap-northeast-1',
    sesFromAddress: () => process.env.SES_FROM_ADDRESS,
    sesConfigurationSet: () => process.env.SES_CONFIGURATION_SET,
    sesRegion: () => process.env.SES_REGION ?? process.env.AWS_REGION ?? 'ap-northeast-1',
    /** Patients may ask for SMS. Turn it on once the AWS account can send SMS; booking/sms.ts reads it. */
    smsEnabled: () => process.env.SMS_ENABLED === 'true',
    /** SNS region for patient texts. Unset (local, CI) logs the text instead of sending it. */
    smsRegion: () => process.env.SMS_REGION,
    /** Role the API assumes to text a patient (FindadocApi). Unset uses the default credentials. */
    smsSenderRoleArn: () => process.env.SMS_SENDER_ROLE_ARN,
    /** Alphanumeric sender ID, where the destination country allows one. Unset sends without one. */
    smsSenderId: () => process.env.SMS_SENDER_ID,
    /** SNS topic that AWS Chatbot posts to the moderators' Slack channel. Unset turns the notice off. */
    submissionsTopicArn: () => process.env.SUBMISSIONS_TOPIC_ARN
}

console.log('🔌 Loaded env variables 🔌')

export { envVariables }
