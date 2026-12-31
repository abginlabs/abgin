# Abgin with Laravel and Livewire

This example uses Blade for component markup and Vite to bundle Abgin from npm. Use PHP 8.3 or later and Composer.
Run the [packed consumer workflow](../README.md) with `--only laravel` to try the release candidate. The commands below
assume Abgin is available on npm.

```sh
composer create-project laravel/laravel:13.11.0 app
cd app
composer require livewire/livewire:4.4.10
# Copy this folder's files into the application (they replace package.json, vite.config.js,
# resources/css/app.css, resources/js/app.js, and routes/web.php), and delete package-lock.json.
npm install
npm run build
php artisan serve
```

- [The Blade page](resources/views/home.blade.php) applies component classes to native elements. Use
  `?dir=rtl`, `?theme=dark`, or `?appearance=glass` to set the layout attributes.
- Livewire morphs the tabs, list, and validation messages in `TaskList`. Automatic mounting follows those updates.
  The browser handler in [app.js](resources/js/app.js) converts the component's `notify` event to a toast.
- With `wire:navigate`, the app module initializes once and automatic mounting follows the new page content.
- The example imports `@abgin/abgin/css`, which is Standard, and `@abgin/abgin/styles/glass.css` for CSS Glass. A Standard-only
  application leaves out the second import.

For a Tailwind build, use the [verified Tailwind and Vite versions](../../packages/tailwind/README.md) and add
`tailwindcss()` alongside Laravel's Vite plugin. Use `@import "tailwindcss";` and `@plugin "@abgin/abgin/tailwind";` in
the CSS entry point and keep any `@source` declarations for application templates. The Tailwind example provides
plugin smoke coverage. The Laravel smoke tests use the standalone CSS entry point.
