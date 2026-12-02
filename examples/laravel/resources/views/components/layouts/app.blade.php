{{-- The layout: Abgin's configuration is attributes, so the server sets theme and direction like any other attribute.
     Livewire adds its own script to pages with components; wire:navigate swaps the body and keeps this head. --}}
<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}"
      dir="{{ request('dir') === 'rtl' ? 'rtl' : 'ltr' }}"
      data-theme="{{ in_array(request('theme'), ['light', 'dark'], true) ? request('theme') : 'auto' }}"
      data-appearance="{{ request('appearance') === 'glass' ? 'glass' : 'standard' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title ?? 'Abgin with Laravel' }}</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    <a class="skip-link" href="#main">Skip to the content</a>
    <header>
        <nav class="navbar" aria-label="Main">
            <a class="navbar-brand" href="{{ route('home') }}" wire:navigate>Tasks</a>
            <ul class="navbar-items">
                <li><a class="navbar-link" href="{{ route('home') }}" wire:navigate @if (request()->routeIs('home')) aria-current="page" @endif>Home</a></li>
                <li><a class="navbar-link" href="{{ route('settings') }}" wire:navigate @if (request()->routeIs('settings')) aria-current="page" @endif id="settings-link">Settings</a></li>
            </ul>
            <div class="navbar-end">
                <div class="dropdown">
                    <button type="button" class="btn btn-ghost" popovertarget="account" id="account-button">Account</button>
                    <div class="dropdown-menu" popover id="account" data-placement="block-end end">
                        <ul class="menu">
                            <li><a class="menu-item" href="{{ route('settings') }}" wire:navigate>Profile</a></li>
                            <li><a class="menu-item" href="{{ route('home', ['dir' => 'rtl']) }}">Right to left</a></li>
                        </ul>
                    </div>
                </div>
            </div>
        </nav>
    </header>
    <main id="main" class="page" tabindex="-1">
        {{ $slot }}
    </main>
</body>
</html>
