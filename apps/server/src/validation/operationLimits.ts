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

/**
 * The shape of one selection set, measured from its own level. `rootFieldCounts` holds the fields
 * at that level, which count as root fields only when the set sits at the operation root.
 * `depth` is -1 when the set holds only introspection fields.
 */
type Shape = {
    rootFieldCounts: Map<string, number>
    aliases: number
    depth: number
}

/** Fragments measured so far, so each fragment is walked once however many times it is spread. */
type MeasureState = {
    fragments: Fragments
    measured: Map<string, Shape>
    inProgress: Set<string>
}

/** Counts stop here, so a fragment spread many times cannot overflow a number. */
const COUNT_CEILING = 1_000_000

/** Rejects an operation over OPERATION_LIMITS, or one that asks for the same root list field twice. */
export const operationLimitsRule: ValidationRule = (context: ValidationContext): ASTVisitor => {
    // One index and one set of fragment shapes per document, so many operations cost no more than one each.
    let state: MeasureState | null = null

    return {
        OperationDefinition(operation: OperationDefinitionNode) {
            state ??= { fragments: documentFragments(context), measured: new Map(), inProgress: new Set() }
            reportProblem(context, operation, measure(operation.selectionSet, state))
        }
    }
}

function documentFragments(context: ValidationContext): Fragments {
    const fragments: Fragments = new Map()
    for (const definition of context.getDocument().definitions) {
        if (definition.kind === Kind.FRAGMENT_DEFINITION) {
            fragments.set(definition.name.value, definition)
        }
    }
    return fragments
}

function reportProblem(context: ValidationContext, operation: OperationDefinitionNode, shape: Shape): void {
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

/**
 * Measures a selection set. Each fragment is measured once and its shape reused at every spread,
 * so the cost is linear in the document. A fragment cycle adds nothing.
 */
function measure(selectionSet: SelectionSetNode, state: MeasureState): Shape {
    const shape: Shape = { rootFieldCounts: new Map(), aliases: 0, depth: -1 }
    for (const selection of selectionSet.selections) {
        if (selection.kind === Kind.FIELD) {
            if (selection.alias !== undefined) {
                shape.aliases = capped(shape.aliases + 1)
            }
            addCount(shape.rootFieldCounts, selection.name.value, 1)
            if (selection.name.value.startsWith('__')) {
                continue
            }
            shape.depth = Math.max(shape.depth, 0)
            if (selection.selectionSet !== undefined) {
                const child = measure(selection.selectionSet, state)
                shape.aliases = capped(shape.aliases + child.aliases)
                shape.depth = Math.max(shape.depth, child.depth + 1)
            }
        } else if (selection.kind === Kind.INLINE_FRAGMENT) {
            mergeInto(shape, measure(selection.selectionSet, state))
        } else {
            const fragmentShape = measureFragment(selection.name.value, state)
            if (fragmentShape !== null) {
                mergeInto(shape, fragmentShape)
            }
        }
    }
    return shape
}

function measureFragment(name: string, state: MeasureState): Shape | null {
    const known = state.measured.get(name)
    if (known !== undefined) {
        return known
    }
    const fragment = state.fragments.get(name)
    if (fragment === undefined || state.inProgress.has(name)) {
        return null
    }
    state.inProgress.add(name)
    const shape = measure(fragment.selectionSet, state)
    state.inProgress.delete(name)
    state.measured.set(name, shape)
    return shape
}

function mergeInto(target: Shape, source: Shape): void {
    for (const [name, count] of source.rootFieldCounts) {
        addCount(target.rootFieldCounts, name, count)
    }
    target.aliases = capped(target.aliases + source.aliases)
    target.depth = Math.max(target.depth, source.depth)
}

function addCount(counts: Map<string, number>, name: string, count: number): void {
    counts.set(name, capped((counts.get(name) ?? 0) + count))
}

function capped(count: number): number {
    return Math.min(count, COUNT_CEILING)
}

function operationProblem(shape: Shape, root: GraphQLObjectType | null): string | null {
    let rootFields = 0
    for (const count of shape.rootFieldCounts.values()) {
        rootFields = capped(rootFields + count)
    }
    if (rootFields > OPERATION_LIMITS.rootFields) {
        return `An operation may ask for at most ${OPERATION_LIMITS.rootFields} root fields.`
    }
    if (shape.aliases > OPERATION_LIMITS.aliases) {
        return `An operation may use at most ${OPERATION_LIMITS.aliases} aliases.`
    }
    if (shape.depth > OPERATION_LIMITS.depth) {
        return `An operation may nest fields at most ${OPERATION_LIMITS.depth} levels deep.`
    }
    const repeatedList = repeatedListField(shape.rootFieldCounts, root)
    if (repeatedList !== null) {
        return `An operation may ask for the list ${repeatedList} only once.`
    }
    return null
}

/** The first root list field named more than once, such as two aliases of facilities. */
function repeatedListField(counts: ReadonlyMap<string, number>, root: GraphQLObjectType | null): string | null {
    if (root === null) {
        return null
    }
    const fields = root.getFields()
    for (const [name, count] of counts) {
        const field = fields[name]
        // Read the printed type ("[Facility!]!") rather than instanceof, which fails when the
        // schema was built by another copy of graphql-js, as in the test runner.
        if (field === undefined || !String(field.type).startsWith('[')) {
            continue
        }
        if (count > 1) {
            return name
        }
    }
    return null
}
