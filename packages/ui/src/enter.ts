// Puts a value in a field as people do. React and libraries like it watch the `value` property of each field they draw, to
// tell what they set from what people typed: after `field.value = …` they take the `input` event for their own echo, and
// `onChange` hears nothing. The setter of the element's class goes past that watch, as typing does.

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Sets the value, without an event: send `input` and `change` after it. */
export function enter(field: Field, value: string): void {
  Reflect.set(Object.getPrototypeOf(field) as object, "value", value, field);
}
