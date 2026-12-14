<template>
    <div class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text">
        <SkipLink />
        <!-- ClinicLanding renders its header and then the main landmark, so the skip link passes the header. -->
        <div class="flex-1">
            <slot />
        </div>
        <ClinicCreditFooter test-id-prefix="clinic-landing" />
    </div>
</template>

<script setup lang="ts">
import ClinicCreditFooter from '~/components/clinic/ClinicCreditFooter.vue'
</script>
