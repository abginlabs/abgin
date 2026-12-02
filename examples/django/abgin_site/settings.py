"""Settings of the example: templates, static files, and nothing else (no database)."""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
# For local development only.
SECRET_KEY = "example-only-not-a-secret"
DEBUG = True
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]

INSTALLED_APPS = ["django.contrib.staticfiles"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
]
ROOT_URLCONF = "abgin_site.urls"
WSGI_APPLICATION = "abgin_site.wsgi.application"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    }
]
DATABASES = {}
USE_I18N = True
LANGUAGE_CODE = "en"

# `npm run assets` copies the built files of the abgin package here (see README.md).
STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
