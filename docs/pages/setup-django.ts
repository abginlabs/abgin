import { versionPlace } from "./kit/page.ts";
import { setupPage } from "./kit/setup.ts";

const cdn = `https://cdn.jsdelivr.net/npm/@abgin/abgin@${versionPlace}/dist`;

export const page = setupPage({
  since: "0.6.0",
  name: "django",
  title: "Django",
  source: "examples/django/README.md",
  lead: "Your templates write the HTML, Abgin gives it its look. No Node.js, no build.",
  install: "python -m pip install django",
  installNote: "Abgin itself needs no package. Your base template loads it.",
  styles: `<!-- templates/base.html, in the head -->
[[<link rel="stylesheet" href="${cdn}/css/standard.css">]]`,
  script: `<!-- templates/base.html, at the end of the body -->
<script type="module">
  import { [[start]] } from "${cdn}/abgin.js";
  start();
</script>`,
  where: "a template",
  check: (tabs) => `{% extends "base.html" %}

{% block content %}
${tabs}
{% endblock %}`,
  samples: [
    {
      title: "A form with errors",
      note: "Django checks the form, and the field shows what it says.",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="{{ form.email.id_for_label }}">{{ form.email.label }}</label>
  [[{{ form.email }}]]
  {% for error in form.email.errors %}
    <p class="field-error">{{ error }}</p>
  {% endfor %}
</div>`,
      next: [
        `# forms.py
class OrderForm(forms.Form):
    email = forms.EmailField(widget=forms.EmailInput(attrs=[[{"class": "input"}]]))`,
      ],
      live: `<div class="field">
  <label class="field-label" for="id_email">Email</label>
  <input class="input input-error" id="id_email" name="email" value="sara@" aria-invalid="true" aria-describedby="id_email_error">
  <p class="field-error" id="id_email_error">Enter a valid email address.</p>
</div>`,
    },
  ],
  look: [
    `<link rel="stylesheet" href="${cdn.replace("/abgin@", "/styles@")}/[[clay.css]]">`,
    `<html lang="en" [[data-style="clay"]]>`,
  ],
  tailwind: {
    title: "Serve the files yourself",
    text: "Copy the folder dist of the package @abgin/abgin to static/abgin.",
    code: `{% load static %}
<link rel="stylesheet" href="[[{% static 'abgin/css/standard.css' %}]]">`,
  },
  points: [
    "HTML that htmx or fetch brings later works by itself.",
    "The same two lines work in Flask, Rails, Go and every other server that writes HTML.",
    'An app in Persian or Arabic needs dir="rtl" on the html element, and nothing else.',
  ],
});
