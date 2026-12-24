<!-- Abgin components in Vue are the same markup. One composable at the root starts the behaviors (useAbgin.ts);
     Vue renders, Abgin follows what is in the page. No wrapper components are needed. -->
<script setup lang="ts">
import { ref } from "vue";
import Reports from "./Reports.vue";
import { useAbgin } from "./useAbgin.ts";

useAbgin();
const reports = ref(true);
const count = ref(0);
const dialog = ref<HTMLDialogElement | null>(null);
</script>

<template>
  <nav class="navbar" aria-label="Main">
    <a class="navbar-brand" href="#main">Tasks</a>
    <div class="navbar-end">
      <div class="dropdown">
        <button type="button" class="btn btn-ghost" popovertarget="account" id="account-button">Account</button>
        <div class="dropdown-menu" popover id="account" data-placement="block-end end">
          <ul class="menu">
            <li><a class="menu-item" href="#main">Profile</a></li>
            <li><a class="menu-item" href="#main">Sign out</a></li>
          </ul>
        </div>
      </div>
    </div>
  </nav>
  <main id="main" class="page">
    <h1>Tasks</h1>
    <div class="row">
      <button type="button" class="btn btn-primary" id="add" @click="count++">Add a task ({{ count }})</button>
      <button type="button" class="btn" id="toggle" @click="reports = !reports">
        {{ reports ? "Hide reports" : "Show reports" }}
      </button>
      <button type="button" class="btn btn-error btn-outline" id="open" @click="dialog?.showModal()">
        Clear tasks
      </button>
    </div>
    <Reports v-if="reports" />
    <ul class="menu" id="tasks">
      <li v-for="i in count" :key="i">
        <span class="menu-item">Task {{ i }}</span>
      </li>
    </ul>
  </main>
  <dialog class="modal" id="clear" ref="dialog" aria-labelledby="clear-title">
    <form class="modal-box" method="dialog">
      <h2 class="modal-title" id="clear-title">Clear all tasks?</h2>
      <div class="modal-actions">
        <button type="submit" class="btn btn-ghost">Cancel</button>
        <button type="submit" class="btn btn-soft btn-error" @click="count = 0">Clear</button>
      </div>
    </form>
  </dialog>
</template>
