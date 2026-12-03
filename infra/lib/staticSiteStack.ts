import { Annotations, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import type { ICertificate } from 'aws-cdk-lib/aws-certificatemanager'
import {
    AccessLevel,
    AllowedMethods,
    type BehaviorOptions,
    CacheCookieBehavior,
    CacheHeaderBehavior,
    CachePolicy,
    CacheQueryStringBehavior,
    Distribution,
    FunctionCode,
    FunctionEventType,
    FunctionRuntime,
    Function as CloudFrontFunction,
    HeadersFrameOption,
    HeadersReferrerPolicy,
    HttpVersion,
    OriginRequestCookieBehavior,
    OriginRequestHeaderBehavior,
    OriginRequestPolicy,
    OriginRequestQueryStringBehavior,
    PriceClass,
    ResponseHeadersPolicy,
    ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront'
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins'
import { OpenIdConnectProvider, PolicyStatement, Role, WebIdentityPrincipal } from 'aws-cdk-lib/aws-iam'
import { HostedZone } from 'aws-cdk-lib/aws-route53'
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3'
import { StringParameter } from 'aws-cdk-lib/aws-ssm'
import type { Construct } from 'constructs'
import type { HostnameState } from './environment.js'
import { addHostnameRecords, distributionAliases } from './hostnameRecords.js'
import { rewritePathFunctionCode } from './webRouting.js'

/** A path on the site that CloudFront sends to another HTTPS origin, such as the Umami proxy. */
export interface StaticSiteProxy {
    /** The path on the site, such as /api/send. */
    path: string
    /** The upstream URL. Its path replaces the site path when they differ (/stats.js → /script.js). */
    target: string
    /** POST through to the origin, never cached. Otherwise GET only, cached as the origin says. */
    allowPost?: boolean
}

/** The GitHub Actions role that publishes this site. */
export interface StaticSiteDeployer {
    roleName: string
    // The full OIDC subject: `${prefix}:ref:refs/heads/main` or `${prefix}:pull_request`.
    subject: string
    description: string
    /** Only keys under this prefix (pr-*). Without it the role writes the whole bucket. */
    keyPrefix?: string
}

export interface StaticSiteStackProps extends StackProps {
    /** Names the CloudFront resources and the SSM parameters: findadoc-<name>-*. */
    name: string
    description: string
    hostnames: Record<string, HostnameState>
    /**
     * The hostname the deploy script prints. For a preview site, the domain under which each
     * pull request gets its own label (pr-123-web.<siteDomain>).
     */
    siteDomain: string
    certificate: ICertificate
    hostedZoneId: string
    zoneName: string
    /** The viewer-request function on every page (webRoutingFunctionCode). */
    routingCode: string
    proxies?: StaticSiteProxy[]
    /** Previews: noindex on every answer, and objects expire after 30 days. */
    preview?: boolean
    deployer: StaticSiteDeployer
}

/** Hashed build files (`/_nuxt/*`) never change under their name. */
export const IMMUTABLE_ASSET_MAX_AGE = Duration.days(365)

/**
 * One static site on S3 and CloudFront (#253). Every web app (www, book, clinic sites, app,
 * admin) is one of these stacks.
 *
 * - The bucket is private. CloudFront reads it with origin access control, and may list it, so
 *   a missing file is a 404 and not a 403.
 * - A CloudFront Function picks the file for each path (see webRouting.ts). Unknown paths get
 *   /404.html with status 404.
 * - `/_nuxt/*` is cached for a year. Every other file is uploaded with
 *   `max-age=0, s-maxage=31536000`: browsers ask each time, CloudFront keeps it until the deploy
 *   invalidates it. The deploy script (.github/scripts/static-site.sh) sets those headers.
 * - Security headers on every page answer.
 * - The deploy role may only sync this bucket (or its pr-* keys) and invalidate this distribution.
 *   The script finds both through SSM parameters under /findadoc/static-sites/<name>/.
 */
export class StaticSiteStack extends Stack {
    readonly bucket: Bucket
    readonly distribution: Distribution

    constructor(scope: Construct, id: string, props: StaticSiteStackProps) {
        super(scope, id, props)

        this.bucket = new Bucket(this, 'SiteBucket', {
            blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
            encryption: BucketEncryption.S3_MANAGED,
            enforceSSL: true,
            // The site is rebuilt from git. A preview that is never cleaned up expires.
            removalPolicy: RemovalPolicy.RETAIN,
            lifecycleRules: [
                { abortIncompleteMultipartUploadAfter: Duration.days(1) },
                ...(props.preview ? [{ expiration: Duration.days(30) }] : []),
            ],
        })

        const origin = S3BucketOrigin.withOriginAccessControl(this.bucket, {
            originAccessLevels: [AccessLevel.READ, AccessLevel.LIST],
        })

        const routing = new CloudFrontFunction(this, 'Routing', {
            functionName: `findadoc-${props.name}-routing`,
            comment: `Picks the file for each path on ${props.description}`,
            runtime: FunctionRuntime.JS_2_0,
            code: FunctionCode.fromInline(props.routingCode),
        })

        const headers = securityHeaders(this, props.name, props.preview === true)
        const pageCachePolicy = new CachePolicy(this, 'PageCache', {
            cachePolicyName: `findadoc-${props.name}-pages`,
            comment: 'Pages and files: kept until the deploy invalidates them. No query, header, or cookie in the key.',
            defaultTtl: Duration.days(1),
            minTtl: Duration.seconds(0),
            maxTtl: IMMUTABLE_ASSET_MAX_AGE,
            queryStringBehavior: CacheQueryStringBehavior.none(),
            headerBehavior: CacheHeaderBehavior.none(),
            cookieBehavior: CacheCookieBehavior.none(),
            enableAcceptEncodingGzip: true,
            enableAcceptEncodingBrotli: true,
        })
        const routed = { function: routing, eventType: FunctionEventType.VIEWER_REQUEST }

        const aliases = distributionAliases(props.hostnames)
        this.distribution = new Distribution(this, 'Distribution', {
            comment: `findadoc ${props.description}`,
            domainNames: aliases.length ? aliases : undefined,
            certificate: aliases.length ? props.certificate : undefined,
            priceClass: PriceClass.PRICE_CLASS_200,
            httpVersion: HttpVersion.HTTP2_AND_3,
            enableIpv6: true,
            // The routing function rewrites / first. This keeps a bare bucket request from listing it.
            defaultRootObject: 'index.html',
            // A preview has no page at the bucket root, so its misses keep S3's plain 404.
            errorResponses: props.preview
                ? undefined
                : [{ httpStatus: 404, responseHttpStatus: 404, responsePagePath: '/404.html', ttl: Duration.minutes(1) }],
            defaultBehavior: {
                origin,
                allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
                cachePolicy: pageCachePolicy,
                responseHeadersPolicy: headers,
                viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                compress: true,
                functionAssociations: [routed],
            },
            additionalBehaviors: {
                // Previews keep their files under pr-*, so they need the routing function here too.
                '/_nuxt/*': {
                    origin,
                    allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
                    cachePolicy: CachePolicy.CACHING_OPTIMIZED,
                    responseHeadersPolicy: headers,
                    viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                    compress: true,
                    functionAssociations: props.preview ? [routed] : undefined,
                },
                ...proxyBehaviors(this, props.name, props.proxies ?? []),
            },
        })

        // CDK warns that LIST lets a bare bucket request list keys. The routing function turns / into
        // a file first, defaultRootObject covers the rest, and the keys are the site's public files.
        Annotations.of(this).acknowledgeWarning(
            '@aws-cdk/aws-cloudfront-origins:listBucketSecurityRisk',
            'The routing function and defaultRootObject answer /, and every key is a public page'
        )

        const zone = HostedZone.fromHostedZoneAttributes(this, 'Zone', {
            hostedZoneId: props.hostedZoneId,
            zoneName: props.zoneName,
        })
        addHostnameRecords(this, zone, props.hostnames, this.distribution)

        const parameterPath = `/findadoc/static-sites/${props.name}`
        new StringParameter(this, 'BucketNameParameter', {
            parameterName: `${parameterPath}/bucket-name`,
            stringValue: this.bucket.bucketName,
        })
        new StringParameter(this, 'DistributionIdParameter', {
            parameterName: `${parameterPath}/distribution-id`,
            stringValue: this.distribution.distributionId,
        })
        new StringParameter(this, 'SiteDomainParameter', {
            parameterName: `${parameterPath}/site-domain`,
            stringValue: props.siteDomain,
        })

        const deployRole = deployerRole(this, props.deployer, {
            bucketArn: this.bucket.bucketArn,
            distributionArn: this.formatArn({
                service: 'cloudfront',
                region: '',
                resource: 'distribution',
                resourceName: this.distribution.distributionId,
            }),
            parameterArn: this.formatArn({
                service: 'ssm',
                resource: 'parameter',
                resourceName: `${parameterPath.slice(1)}/*`,
            }),
        })

        new CfnOutput(this, 'BucketName', { value: this.bucket.bucketName })
        new CfnOutput(this, 'DistributionId', { value: this.distribution.distributionId })
        new CfnOutput(this, 'DistributionDomainName', { value: this.distribution.distributionDomainName })
        new CfnOutput(this, 'DeployRoleArn', { value: deployRole.roleArn })
    }
}

/**
 * Headers on every answer from the bucket. HSTS covers subdomains: every findadoc.jp name is
 * HTTPS. Framing is same-origin only; nothing embeds the site. Geolocation stays on for Near me
 * on /search (#331). Previews also say noindex, so a preview never competes with www.
 */
function securityHeaders(scope: Construct, name: string, preview: boolean): ResponseHeadersPolicy {
    return new ResponseHeadersPolicy(scope, 'SecurityHeaders', {
        responseHeadersPolicyName: `findadoc-${name}-security-headers`,
        comment: 'HSTS, nosniff, referrer, framing, and permissions',
        securityHeadersBehavior: {
            strictTransportSecurity: {
                accessControlMaxAge: Duration.days(730),
                includeSubdomains: true,
                override: true,
            },
            contentTypeOptions: { override: true },
            referrerPolicy: { referrerPolicy: HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
            frameOptions: { frameOption: HeadersFrameOption.SAMEORIGIN, override: true },
        },
        customHeadersBehavior: {
            customHeaders: [
                { header: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)', override: true },
                ...(preview ? [{ header: 'X-Robots-Tag', value: 'noindex, nofollow', override: true }] : []),
            ],
        },
    })
}

/**
 * Paths sent to another origin. The origin gets the user agent and content type, and CloudFront
 * adds the viewer address to X-Forwarded-For. No cookies and no other headers: analytics and
 * consent cookies on findadoc.jp stay with us.
 */
function proxyBehaviors(scope: Construct, name: string, proxies: StaticSiteProxy[]): Record<string, BehaviorOptions> {
    if (proxies.length === 0) {
        return {}
    }

    const originRequestPolicy = new OriginRequestPolicy(scope, 'ProxyRequest', {
        originRequestPolicyName: `findadoc-${name}-proxy`,
        comment: 'User agent and content type only',
        headerBehavior: OriginRequestHeaderBehavior.allowList('user-agent', 'content-type'),
        cookieBehavior: OriginRequestCookieBehavior.none(),
        queryStringBehavior: OriginRequestQueryStringBehavior.none(),
    })

    return Object.fromEntries(proxies.map((proxy, index) => {
        const target = new URL(proxy.target)
        const rewrite = target.pathname === proxy.path
            ? undefined
            : new CloudFrontFunction(scope, `ProxyPath${index}`, {
                functionName: `findadoc-${name}-proxy-${index}`,
                comment: `${proxy.path} is ${target.pathname} on ${target.hostname}`,
                runtime: FunctionRuntime.JS_2_0,
                code: FunctionCode.fromInline(rewritePathFunctionCode(target.pathname)),
            })

        const behavior: BehaviorOptions = {
            origin: new HttpOrigin(target.hostname),
            allowedMethods: proxy.allowPost ? AllowedMethods.ALLOW_ALL : AllowedMethods.ALLOW_GET_HEAD,
            cachePolicy: proxy.allowPost ? CachePolicy.CACHING_DISABLED : CachePolicy.USE_ORIGIN_CACHE_CONTROL_HEADERS,
            originRequestPolicy,
            viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
            compress: true,
            functionAssociations: rewrite
                ? [{ function: rewrite, eventType: FunctionEventType.VIEWER_REQUEST }]
                : undefined,
        }
        return [proxy.path, behavior]
    }))
}

/**
 * The GitHub Actions role: sync the bucket (or only its keyPrefix keys), invalidate the
 * distribution, and read this site's SSM parameters. Nothing else.
 */
function deployerRole(scope: Stack, deployer: StaticSiteDeployer, arns: {
    bucketArn: string
    distributionArn: string
    parameterArn: string
}): Role {
    const providerArn = OpenIdConnectProvider.fromOpenIdConnectProviderArn(
        scope,
        'GithubOidcProvider',
        `arn:aws:iam::${scope.account}:oidc-provider/token.actions.githubusercontent.com`,
    ).openIdConnectProviderArn

    const role = new Role(scope, 'DeployRole', {
        roleName: deployer.roleName,
        description: deployer.description,
        maxSessionDuration: Duration.hours(1),
        assumedBy: new WebIdentityPrincipal(providerArn, {
            StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub': deployer.subject,
            },
        }),
    })

    const keys = deployer.keyPrefix ?? '*'
    role.addToPolicy(new PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [arns.bucketArn],
        conditions: deployer.keyPrefix ? { StringLike: { 's3:prefix': [deployer.keyPrefix] } } : undefined,
    }))
    role.addToPolicy(new PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        resources: [`${arns.bucketArn}/${keys}`],
    }))
    role.addToPolicy(new PolicyStatement({
        actions: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
        resources: [arns.distributionArn],
    }))
    role.addToPolicy(new PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [arns.parameterArn],
    }))

    return role
}
