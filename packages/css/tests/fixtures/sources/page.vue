<script setup lang="ts">
defineProps<{ primary: boolean; size?: string }>();
</script>

<template>
  <section class="card">
    <button type="button" class="btn" :class="[{ 'btn-primary': primary }, size && `btn-${size}`]">Save changes</button>
  </section>
</template>
