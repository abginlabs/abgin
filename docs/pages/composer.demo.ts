import type { Scope } from "@abgin/core/lifecycle";

const ANSWERS = [
  "Most of them want sun for half of the day. Turn the pots a little every week, and they grow straight.",
  "Water in the morning, and only when the top of the soil is dry. Too much water harms more plants than too little.",
  "Cut the old flowers off. The plant then puts its strength into new ones, often until the first frost.",
];

/** Answers a question after a moment, so the round button has something to stop. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#composer-try .composer");
  const chat = page.querySelector<HTMLElement>("#composer-try .chat");
  const text = form?.querySelector("textarea");
  if (!form || !chat || !text) return;
  let timer = 0;
  let count = 0;
  const group = (kind: string, inside: HTMLElement) => {
    const item = document.createElement("li");
    const stack = document.createElement("div");
    item.className = `chat-group${kind}`;
    stack.className = "chat-stack";
    stack.append(inside);
    item.append(stack);
    // The newest question and its answer are enough here.
    if (kind) chat.replaceChildren(item);
    else chat.append(item);
    return stack;
  };
  const words = (name: string, value: string) => {
    const line = document.createElement("p");
    line.className = name;
    line.textContent = value;
    return line;
  };
  let now: HTMLElement | undefined;
  const answer = (value: string) => {
    clearTimeout(timer);
    const box = document.createElement("div");
    box.className = "chat-answer prose";
    box.append(words("", value));
    now?.replaceChildren(box);
    form.setAttribute("aria-busy", "false");
  };
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
    const names = Array.from(form.querySelector<HTMLInputElement>("[type=file]")?.files ?? [], (file) => file.name);
    group(" chat-mine", words("chat-bubble", [text.value.trim(), ...names].filter(Boolean).join(", ")));
    const line = words("chat-now", "Looking in the garden book");
    line.setAttribute("role", "status");
    now = group("", line);
    form.reset();
    form.setAttribute("aria-busy", "true");
    timer = window.setTimeout(() => {
      answer(ANSWERS[count++ % ANSWERS.length] ?? "");
    }, 3500);
  });
  scope.listen(form, "abgin:stop", () => {
    answer("You stopped the answer.");
  });
  scope.onDispose(() => {
    clearTimeout(timer);
  });
}
