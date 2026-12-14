import { createScope } from "@abgin/core/lifecycle";
import { calendar } from "@abgin/ui/calendar";
import { picker } from "@abgin/ui/picker";
import { stepper } from "@abgin/ui/stepper";

const scope = createScope();
const form = document.querySelector<HTMLFormElement>("#review-form")!;
const email = document.querySelector<HTMLInputElement>("#input")!;
const error = document.querySelector<HTMLElement>("#email-error-container")!;
const result = document.querySelector<HTMLElement>("#form-status")!;
const range = document.querySelector<HTMLInputElement>("#range")!;
const length = document.querySelector<HTMLOutputElement>("#review-length")!;
const rows = document.querySelector<HTMLTableElement>("#table")!;
const selected = document.querySelector<HTMLElement>("#selection-status")!;
const reviewers = document.querySelector<HTMLElement>("#stepper")!;
const day = document.querySelector<HTMLElement>("#calendar")!;
const dayInput = document.querySelector<HTMLInputElement>("#review-day")!;
const dayText = document.querySelector<HTMLOutputElement>("#review-date")!;
const time = document.querySelector<HTMLFieldSetElement>("#picker")!;
const timeText = document.querySelector<HTMLOutputElement>("#review-time")!;

stepper.mount(reviewers);
scope.onDispose(() => {
  stepper.unmount(reviewers);
});

// The browser supplies the email validity check. This form presents and clears its own message.
form.noValidate = true;
scope.onDispose(() => {
  form.noValidate = false;
});
function showError(invalid: boolean) {
  error.hidden = !invalid;
  email.setAttribute("aria-describedby", invalid ? "email-hint email-error" : "email-hint");
  if (invalid) email.setAttribute("aria-invalid", "true");
  else email.removeAttribute("aria-invalid");
}

scope.listen(form, "submit", (event) => {
  event.preventDefault();
  const invalid = !email.validity.valid;
  showError(invalid);
  result.textContent = invalid ? "" : "Review request recorded for this demonstration.";
  if (invalid) email.focus();
});

scope.listen(email, "input", () => {
  result.textContent = "";
  if (email.validity.valid) showError(false);
});

calendar.mount(day);
scope.onDispose(() => {
  calendar.unmount(day);
});
scope.listen(dayInput, "change", () => {
  const date = dayInput.valueAsDate;
  dayText.value = date
    ? date.toLocaleDateString(undefined, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" })
    : "";
});

picker.mount(time);
scope.onDispose(() => {
  picker.unmount(time);
});
scope.listen(time, "change", () => {
  const data = new FormData(form);
  timeText.value = `${String(data.get("hour"))}:${String(data.get("minute"))} ${String(data.get("half")).toUpperCase()}`;
});

scope.listen(range, "input", () => {
  length.value = `${range.value} minutes`;
});

scope.listen(rows, "change", (event) => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement) || control.type !== "checkbox") return;
  const row = control.closest("tr")!;
  if (control.checked) row.setAttribute("aria-selected", "true");
  else row.removeAttribute("aria-selected");
  const total = rows.querySelectorAll("input[type=checkbox]:checked").length;
  selected.textContent = `${total} ${total === 1 ? "report" : "reports"} selected`;
});

window.addEventListener(
  "pagehide",
  (event) => {
    if (!event.persisted) scope.dispose();
  },
  { signal: scope.signal },
);
