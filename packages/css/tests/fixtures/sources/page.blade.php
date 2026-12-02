@props(['color' => 'primary'])

<x-layout>
    <section {{ $attributes->class(['card', 'card-compact' => $compact]) }}>
        <button type="submit" @class(['btn', 'btn-primary' => $color === 'primary', "btn-{$color}" => $color !== 'primary'])>
            {{ __('Save changes') }}
        </button>
    </section>
</x-layout>
