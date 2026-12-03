import type { Distribution } from 'aws-cdk-lib/aws-cloudfront'
import { ARecord, AaaaRecord, type IHostedZone, RecordTarget } from 'aws-cdk-lib/aws-route53'
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets'
import type { Construct } from 'constructs'
import type { HostnameState } from './environment.js'

/** The hostnames a distribution answers for: those in state 'live' or 'alias' (see HostnameState). */
export function distributionAliases(hostnames: Record<string, HostnameState>): string[] {
    return Object.entries(hostnames)
        .filter(([, state]) => state === 'live' || state === 'alias')
        .map(([name]) => name)
}

/**
 * The Route 53 A and AAAA records for every hostname in state 'dns' or 'live'. Record ids come from
 * the labels under the zone (api-staging → RecordApiStagingA, *.preview → RecordWildcardPreviewA),
 * so a deployed stack keeps its records when this list grows.
 */
export function addHostnameRecords(
    scope: Construct,
    zone: IHostedZone,
    hostnames: Record<string, HostnameState>,
    distribution: Distribution
): void {
    const target = RecordTarget.fromAlias(new CloudFrontTarget(distribution))

    for (const [name, state] of Object.entries(hostnames)) {
        if (state === 'alias') {
            continue
        }

        const recordName = name.replace(`.${zone.zoneName}`, '')
        const id = `Record${recordName
            .replace(/\*/g, 'wildcard')
            .split(/[^a-z0-9]/)
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join('')}`

        new ARecord(scope, `${id}A`, { zone, recordName, target })
        new AaaaRecord(scope, `${id}Aaaa`, { zone, recordName, target })
    }
}
