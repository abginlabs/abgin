from django import forms


class ContactForm(forms.Form):
    """Rendered field by field in the template, with Abgin's field, input, and error classes."""

    name = forms.CharField(max_length=80)
    email = forms.EmailField()
    topic = forms.ChoiceField(choices=[("support", "Support"), ("sales", "Sales")])
