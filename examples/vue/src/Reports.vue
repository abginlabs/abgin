<template>
  <div class="tabs" id="reports">
    <div class="tabs-list" role="tablist" aria-label="Reports">
      <button type="button" class="tab" role="tab" id="tab-week" aria-controls="panel-week" aria-selected="true">
        Week
      </button>
      <button type="button" class="tab" role="tab" id="tab-month" aria-controls="panel-month" aria-selected="false">
        Month
      </button>
    </div>
    <div class="tabs-panel" role="tabpanel" id="panel-week">Twelve tasks were closed this week.</div>
    <div class="tabs-panel" role="tabpanel" id="panel-month" hidden>Forty tasks were closed this month.</div>
  </div>
</template>
