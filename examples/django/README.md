# Abgin with Django

Django serves the built files from `abgin` through its static-files system. The example installs Django with Python
and Abgin with npm. Run the [packed consumer workflow](../README.md) with `--only django` to try the release
candidate. The commands below assume Abgin is available on npm.

```sh
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm install
npm run assets
.venv/bin/python manage.py runserver
```

Use `.\.venv\Scripts\python.exe` in PowerShell in place of `.venv/bin/python`. The asset command copies
`node_modules/abgin/dist/` into `static/abgin/`. Django's `collectstatic` includes those files for deployment.

- [The base template](templates/base.html) loads `abgin/css/abgin.css` through Django's `static` tag and starts
  `abgin/abgin.js` as an ES module. Add `?appearance=glass` to switch to CSS Glass.
- [The form template](templates/home.html) uses `field`, `input`, and `select` for fields and adds `field-error`
  and `aria-invalid` for server-side errors.
- Automatic mounting picks up components added by a `fetch` response. Add `?dir=rtl` to set RTL on the document.
