import type { ICertificate } from 'aws-cdk-lib/aws-certificatemanager'
import {
    AllowedMethods,
    CacheCookieBehavior,
    CacheHeaderBehavior,
    CachePolicy,
    CacheQueryStringBehavior,
    Distribution,
    type ErrorResponse,
    FunctionCode,
    FunctionEventType,
    FunctionRuntime,
    Function as CloudFrontFunction,
    HttpVersion,
    OriginRequestPolicy,
    PriceClass,
    HeadersFrameOption,
    HeadersReferrerPolicy,
    ResponseHeadersPolicy,
    ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront'
import { FunctionUrlOrigin } from 'aws-cdk-lib/aws-cloudfront-origins'
import { FunctionUrlAuthType, type IFunction, type FunctionUrl } from 'aws-cdk-lib/aws-lambda'
import { ARecord, AaaaRecord, HostedZone, RecordTarget } from 'aws-cdk-lib/aws-route53'
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets'
import type { Construct } from 'constructs'
import { Duration } from 'aws-cdk-lib'
import type { HostnameState } from './environment.js'

export interface FunctionUrlEdgeProps {
    fn: IFunction & { addFunctionUrl: (options: { authType: FunctionUrlAuthType }) => FunctionUrl }
    // "API" or "MCP", used in descriptions.
    label: string
    // Names for the CloudFront resources: `${name}-viewer-ip` for the function.
    name: string
    // Each hostname and how it is attached. Record ids come from the first label (api-staging → RecordApiStagingA).
    hostnames: Record<string, HostnameState>
    // For the distribution's comment, such as api-staging.findadoc.jp.
    description: string
    certificate: ICertificate
    // Sent to the origin in x-findadoc-edge. The app trusts x-findadoc-viewer-ip only with it.
    edgeSecret: string
    hostedZoneId: string
    zoneName: string
    // Construct ids, kept stable so a deployed stack keeps its resources.
    ids: {
        viewerIp: string
        distribution: string
        // Needed with cachePublicReads.
        cachePolicy?: string
    }
    // Let CloudFront keep GET answers the origin marks public (#242). Off: nothing is cached.
    cachePublicReads?: boolean
}

/**
 * How long CloudFront may keep a GET answer the API marked `public` (#242). The API sets
 * `max-age=60, stale-while-revalidate=300`; this ceiling stops a wrong header from pinning
 * an answer for a day.
 */
export const PUBLIC_READ_MAX_TTL = Duration.minutes(10)

/**
 * The cache key for public GraphQL reads (#242).
 * - The whole query string: `query` and `variables` are the request.
 * - `Origin`: the API answers with that origin in Access-Control-Allow-Origin, so each site
 *   gets its own copy.
 * - `Authorization`: a request with a token never shares an entry with one without. The API
 *   also marks every answer to a token `private, no-store`, so CloudFront does not store it.
 * - No cookies. The default TTL is 0, so an answer without `Cache-Control: public` is not kept.
 */
/**
 * CloudFront keeps a 4xx or 5xx for 10 seconds when the origin sends no Cache-Control, such as
 * a Lambda 502. With caching on, one failure would then reach every visitor, and the client's
 * retry would get the same copy. Keep none.
 */
const UNCACHED_ERROR_STATUSES = [400, 403, 404, 405, 414, 416, 500, 501, 502, 503, 504]
const UNCACHED_ERRORS: ErrorResponse[] = UNCACHED_ERROR_STATUSES.map(httpStatus => ({ httpStatus, ttl: Duration.seconds(0) }))

/** HSTS for a year, nosniff, no framing and no referrer on every answer, whatever the origin sent. */
export function securityHeadersPolicy(scope: Construct, id: string, name: string): ResponseHeadersPolicy {
    return new ResponseHeadersPolicy(scope, id, {
        responseHeadersPolicyName: `${name}-security-headers`,
        comment: 'HSTS, nosniff, no framing, and no referrer',
        securityHeadersBehavior: {
            strictTransportSecurity: {
                accessControlMaxAge: Duration.days(365),
                includeSubdomains: true,
                override: true,
            },
            contentTypeOptions: { override: true },
            frameOptions: { frameOption: HeadersFrameOption.DENY, override: true },
            referrerPolicy: { referrerPolicy: HeadersReferrerPolicy.NO_REFERRER, override: true },
        },
    })
}

function publicReadCachePolicy(scope: Construct, id: string, name: string): CachePolicy {
    return new CachePolicy(scope, id, {
        cachePolicyName: `${name}-public-reads`,
        comment: 'GET answers the API marks public. Keyed on the query, Origin, and Authorization.',
        defaultTtl: Duration.seconds(0),
        minTtl: Duration.seconds(0),
        maxTtl: PUBLIC_READ_MAX_TTL,
        queryStringBehavior: CacheQueryStringBehavior.all(),
        headerBehavior: CacheHeaderBehavior.allowList('authorization', 'origin'),
        cookieBehavior: CacheCookieBehavior.none(),
        enableAcceptEncodingGzip: true,
        enableAcceptEncodingBrotli: true,
    })
}

/**
 * A Lambda Function URL behind CloudFront, with its hostnames attached as their states say
 * (see HostnameState in environment.ts).
 * Caching is off unless `cachePublicReads` is set: then a GET the origin marks public is kept
 * (see publicReadCachePolicy). POST, OPTIONS, and every other answer still reach the origin. The managed AllViewerExceptHostHeader policy sends every viewer header but
 * Host (a Function URL only answers its own hostname), plus CloudFront's viewer location
 * headers. A custom policy cannot add those to "all but Host".
 * That policy also forwards cookies. The API reads none, so the function drops them all and the
 * origin gets no cookies, as before: analytics and consent cookies on .findadoc.jp stay off the API.
 * A CloudFront Function writes the viewer's address to x-findadoc-viewer-ip and
 * CloudFront-Viewer-Country to x-findadoc-viewer-country, replacing anything the client sent,
 * and the origin adds the edge secret. Rate limits count people rather than CloudFront edges,
 * and booking is offered only to viewers in Japan (#173; clientIpFrom and viewerCountryFrom in
 * @findadoc/utils). Inside CloudFront's free tier at this traffic.
 */
export function addFunctionUrlEdge(scope: Construct, props: FunctionUrlEdgeProps): { distribution: Distribution, functionUrl: FunctionUrl } {
    const functionUrl = props.fn.addFunctionUrl({ authType: FunctionUrlAuthType.NONE })

    const viewerIp = new CloudFrontFunction(scope, props.ids.viewerIp, {
        functionName: `${props.name}-viewer-ip`,
        comment: `Sends the viewer IP and country to the ${props.label}`,
        runtime: FunctionRuntime.JS_2_0,
        code: FunctionCode.fromInline([
            'function handler(event) {',
            '    var headers = event.request.headers',
            '    event.request.cookies = {}',
            '    headers[\'x-findadoc-viewer-ip\'] = { value: event.viewer.ip }',
            '    var country = headers[\'cloudfront-viewer-country\']',
            '    if (country) {',
            '        headers[\'x-findadoc-viewer-country\'] = { value: country.value }',
            '    } else {',
            '        delete headers[\'x-findadoc-viewer-country\']',
            '    }',
            '    return event.request',
            '}',
        ].join('\n')),
    })

    const hostnames = Object.entries(props.hostnames)
    const aliases = hostnames
        .filter(([, state]) => state === 'live' || state === 'alias')
        .map(([name]) => name)

    if (props.cachePublicReads && !props.ids.cachePolicy) {
        throw new Error(`${props.label}: cachePublicReads needs ids.cachePolicy`)
    }
    const cachePolicy = props.cachePublicReads && props.ids.cachePolicy
        ? publicReadCachePolicy(scope, props.ids.cachePolicy, props.name)
        : CachePolicy.CACHING_DISABLED

    const distribution = new Distribution(scope, props.ids.distribution, {
        comment: `findadoc ${props.label} (${props.description})`,
        // A distribution with no hostnames uses its cloudfront.net name and no certificate.
        domainNames: aliases.length ? aliases : undefined,
        certificate: aliases.length ? props.certificate : undefined,
        priceClass: PriceClass.PRICE_CLASS_200,
        httpVersion: HttpVersion.HTTP2_AND_3,
        enableIpv6: true,
        errorResponses: props.cachePublicReads ? UNCACHED_ERRORS : undefined,
        defaultBehavior: {
            origin: new FunctionUrlOrigin(functionUrl, {
                customHeaders: { 'x-findadoc-edge': props.edgeSecret },
            }),
            allowedMethods: AllowedMethods.ALLOW_ALL,
            cachePolicy,
            responseHeadersPolicy: securityHeadersPolicy(scope, `${props.ids.distribution}SecurityHeaders`, props.name),
            originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
            viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
            compress: true,
            functionAssociations: [{ function: viewerIp, eventType: FunctionEventType.VIEWER_REQUEST }],
        },
    })

    const zone = HostedZone.fromHostedZoneAttributes(scope, 'Zone', {
        hostedZoneId: props.hostedZoneId,
        zoneName: props.zoneName,
    })
    const target = RecordTarget.fromAlias(new CloudFrontTarget(distribution))

    for (const [name, state] of hostnames) {
        if (state === 'alias') {
            continue
        }

        const recordName = name.replace(`.${props.zoneName}`, '')
        const id = `Record${recordName.split(/[^a-z0-9]/).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('')}`

        new ARecord(scope, `${id}A`, { zone, recordName, target })
        new AaaaRecord(scope, `${id}Aaaa`, { zone, recordName, target })
    }

    return { distribution, functionUrl }
}
