import {
    GraphQLError,
    Kind,
    type ASTVisitor,
    type FragmentDefinitionNode,
    type GraphQLObjectType,
    type OperationDefinitionNode,
    type SelectionSetNode,
    type ValidationContext,
    type ValidationRule
} from 'graphql'
import { ErrorCode } from '../result.js'

/**
 * Per-operation limits. The list caps in utils/requestedFields.ts apply once per field, so
 * without these one request could ask for the same list many times under different aliases.
 */
export const OPERATION_LIMITS = {
    /** Root fields in one operation, aliases included. Moderation asks for up to 50 facilities by id. */
    rootFields: 60,
    /** Aliased fields anywhere in one operation. */
    aliases: 60,
    /** Nesting below the root. Introspection fields are left to Apollo's own depth limit. */
    depth: 10
} as const

type Fragments = Map<string, FragmentDefinitionNode>

type OperationShape = {
    rootFieldNames: string[]
    aliases: number
    depth: number
}

/** Rejects an operation over OPERATION_LIMITS, or one that asks for the same root list field twice. */
export const operationLimitsRule: ValidationRule = (context: ValidationContext): ASTVisitor => ({
    OperationDefinition(operation: OperationDefinitionNode) {
        const fragments: Fragments = new Map()
        for (const definition of context.getDocument().definitions) {
            if (definition.kind === Kind.FRAGMENT_DEFINITION) {
                fragments.set(definition.name.value, definition)
            }
        }

        const shape: OperationShape = { rootFieldNames: [], aliases: 0, depth: 0 }
        measure(operation.selectionSet, fragments, shape, 0, new Set())
        const problem = operationProblem(shape, rootType(context, operation))
        if (problem !== null) {
            context.reportError(new GraphQLError(problem, {
                nodes: [operation],
                extensions: {
                    errors: [{ field: 'operation', errorCode: ErrorCode.OPERATION_TOO_LARGE, httpStatus: 400 }]
                }
            }))
        }
    }
})

function rootType(context: ValidationContext, operation: OperationDefinitionNode): GraphQLObjectType | null {
    const schema = context.getSchema()
    if (operation.operation === 'mutation') {
        return schema.getMutationType() ?? null
    }
    if (operation.operation === 'subscription') {
        return schema.getSubscriptionType() ?? null
    }
    return schema.getQueryType() ?? null
}

/** Walks the selections. A fragment is followed once per path, so a fragment cycle cannot loop. */
function measure(
    selectionSet: SelectionSetNode,
    fragments: Fragments,
    shape: OperationShape,
    depth: number,
    spreadPath: ReadonlySet<string>
): void {
    for (const selection of selectionSet.selections) {
        if (selection.kind === Kind.FIELD) {
            if (selection.alias !== undefined) {
                shape.aliases += 1
            }
            if (depth === 0) {
                shape.rootFieldNames.push(selection.name.value)
            }
            if (selection.name.value.startsWith('__')) {
                continue
            }
            shape.depth = Math.max(shape.depth, depth)
            if (selection.selectionSet !== undefined) {
                measure(selection.selectionSet, fragments, shape, depth + 1, spreadPath)
            }
        } else if (selection.kind === Kind.INLINE_FRAGMENT) {
            measure(selection.selectionSet, fragments, shape, depth, spreadPath)
        } else {
            const name = selection.name.value
            const fragment = fragments.get(name)
            if (fragment !== undefined && !spreadPath.has(name)) {
                measure(fragment.selectionSet, fragments, shape, depth, new Set([...spreadPath, name]))
            }
        }
    }
}

function operationProblem(shape: OperationShape, root: GraphQLObjectType | null): string | null {
    if (shape.rootFieldNames.length > OPERATION_LIMITS.rootFields) {
        return `An operation may ask for at most ${OPERATION_LIMITS.rootFields} root fields.`
    }
    if (shape.aliases > OPERATION_LIMITS.aliases) {
        return `An operation may use at most ${OPERATION_LIMITS.aliases} aliases.`
    }
    if (shape.depth > OPERATION_LIMITS.depth) {
        return `An operation may nest fields at most ${OPERATION_LIMITS.depth} levels deep.`
    }
    const repeatedList = repeatedListField(shape.rootFieldNames, root)
    if (repeatedList !== null) {
        return `An operation may ask for the list ${repeatedList} only once.`
    }
    return null
}

/** The first root list field named more than once, such as two aliases of facilities. */
function repeatedListField(names: readonly string[], root: GraphQLObjectType | null): string | null {
    if (root === null) {
        return null
    }
    const fields = root.getFields()
    const seen = new Set<string>()
    for (const name of names) {
        const field = fields[name]
        // Read the printed type ("[Facility!]!") rather than instanceof, which fails when the
        // schema was built by another copy of graphql-js, as in the test runner.
        if (field === undefined || !String(field.type).startsWith('[')) {
            continue
        }
        if (seen.has(name)) {
            return name
        }
        seen.add(name)
    }
    return null
}
