import { gql } from 'graphql-request'
import { submissionSelection } from '@findadoc/web-base/utils/graphqlSelection'
import { defineStore } from 'pinia'
import { type Ref, ref } from 'vue'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import type { ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'
import type { Mutation, MutationCreateSubmissionArgs } from '@findadoc/graphql'

export const useSubmissionStore = defineStore('submissionStore', () => {
    const submissionCompleted: Ref = ref(false)

    async function createNewSubmission(newSubmission: MutationCreateSubmissionArgs):
    Promise<ServerResponse<Mutation['createSubmission']>> {
        const serverResponse = await graphQLClientRequestWithRetry<Mutation['createSubmission']>(
            gqlClient.request.bind(gqlClient),
            createSubmissionMutation,
            newSubmission,
            { abortAfterMs: 15000 }
        )

        return serverResponse
    }

    return { createNewSubmission,
        submissionCompleted }
})

const createSubmissionMutation = gql`mutation CreateSubmission($input: CreateSubmissionInput!) {
    createSubmission(input: $input) {
        ${submissionSelection}
    }
}`
