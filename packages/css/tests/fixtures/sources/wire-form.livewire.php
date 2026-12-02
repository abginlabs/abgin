<?php

use Livewire\Component;

new class extends Component {
    public string $variant = 'btn-primary';

    public function render(): string
    {
        return <<<'HTML'
            <form wire:submit="save" class="card">
                <button type="submit" class="btn {{ $variant }}" wire:loading.class="btn-lg">Save changes</button>
            </form>
        HTML;
    }
};
