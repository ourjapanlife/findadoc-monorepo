<template>
    <AdminSession v-if="configured">
        <slot />
    </AdminSession>
    <AdminNotice
        v-else
        :title="t('admin.session.unconfiguredTitle')"
        :message="t('admin.session.unconfiguredMessage')"
    />
</template>

<script setup lang="ts">
import { auth0ClientId } from '~/utils/auth0Config'

const { t } = useI18n()
const configured = auth0ClientId(useRuntimeConfig().public.auth0ClientId) !== null
</script>
