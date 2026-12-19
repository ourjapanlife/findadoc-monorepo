declare module '#app' {
    interface PageMeta {
        /** The page shows its own language picker, so Find a Doc's header leaves it out. */
        ownLocalePicker?: boolean
    }
}

export {}
