const variants = { save: "btn-primary", remove: "btn-error" };

export function button(label, variant) {
  const element = document.createElement("button");
  element.className = `btn ${variants[variant]}`;
  element.textContent = label;
  const box = document.createElement("section");
  box.classList.add("card");
  box.append(element);
  return box;
}
