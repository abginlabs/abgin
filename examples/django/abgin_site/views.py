from django.shortcuts import render

from .forms import ContactForm


def _page(request):
    """Theme, direction, and appearance are attributes; the query string chooses them in this example."""
    return {
        "dir": "rtl" if request.GET.get("dir") == "rtl" else "ltr",
        "theme": request.GET.get("theme") if request.GET.get("theme") in ("light", "dark") else "auto",
        "appearance": "glass" if request.GET.get("appearance") == "glass" else "standard",
    }


def home(request):
    form = ContactForm(request.POST or None)
    sent = request.method == "POST" and form.is_valid()
    if sent:
        form = ContactForm()
    return render(request, "home.html", {"form": form, "sent": sent, **_page(request)})


def report(request):
    """A fragment that the page inserts without reloading; Abgin mounts what it contains."""
    return render(request, "report.html")
