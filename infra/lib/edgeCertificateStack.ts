import { Stack, type StackProps } from 'aws-cdk-lib'
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager'
import { HostedZone } from 'aws-cdk-lib/aws-route53'
import type { Construct } from 'constructs'

export interface EdgeCertificateStackProps extends StackProps {
    hostedZoneId: string
    zoneName: string
    // The first name is the certificate's subject. The rest are alternative names.
    apiDomainNames: string[]
    mcpDomainNames: string[]
    // The static site (#253) and its pull request previews (*.preview.findadoc.jp).
    webDomainNames: string[]
    webPreviewDomainNames: string[]
}

// CloudFront only accepts certificates from us-east-1, so this one stack lives there.
// The certificate is DNS-validated in the findadoc.jp zone and is free.
// The CDK bootstrap has to exist in us-east-1 before the first deploy (see the README).
export class EdgeCertificateStack extends Stack {
    readonly apiCertificate: Certificate
    readonly mcpCertificate: Certificate
    readonly webCertificate: Certificate
    readonly webPreviewCertificate: Certificate

    constructor(scope: Construct, id: string, props: EdgeCertificateStackProps) {
        super(scope, id, props)

        const zone = HostedZone.fromHostedZoneAttributes(this, 'Zone', {
            hostedZoneId: props.hostedZoneId,
            zoneName: props.zoneName,
        })
        const certificate = (id: string, [domainName, ...subjectAlternativeNames]: string[]) =>
            new Certificate(this, id, {
                domainName,
                subjectAlternativeNames,
                validation: CertificateValidation.fromDns(zone),
            })

        this.apiCertificate = certificate('ApiCertificate', props.apiDomainNames)
        this.mcpCertificate = certificate('McpCertificate', props.mcpDomainNames)
        this.webCertificate = certificate('WebCertificate', props.webDomainNames)
        this.webPreviewCertificate = certificate('WebPreviewCertificate', props.webPreviewDomainNames)
    }
}
