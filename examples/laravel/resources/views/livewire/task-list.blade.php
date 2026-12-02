{{-- A Livewire component: every update morphs this markup in place. Abgin's behaviors follow the new markup; nothing
     here calls JavaScript. --}}
<div class="card">
    <div class="card-body">
        <div class="tabs" id="task-tabs">
            <div class="tabs-list" role="tablist" aria-label="Tasks">
                <button type="button" class="tab" role="tab" id="tab-open" aria-controls="panel-open" aria-selected="true">
                    Open ({{ count($open) }})
                </button>
                <button type="button" class="tab" role="tab" id="tab-done" aria-controls="panel-done" aria-selected="false">
                    Done ({{ count($done) }})
                </button>
            </div>
            <div class="tabs-panel" role="tabpanel" id="panel-open">
                <ul class="menu" id="open-tasks">
                    @foreach ($open as $index => $task)
                        <li wire:key="open-{{ $index }}">
                            <button type="button" class="menu-item" wire:click="complete({{ $index }})">{{ $task }}</button>
                        </li>
                    @endforeach
                </ul>
            </div>
            <div class="tabs-panel" role="tabpanel" id="panel-done" hidden>
                <ul class="menu" id="done-tasks">
                    @foreach ($done as $index => $task)
                        <li wire:key="done-{{ $index }}"><span class="menu-item">{{ $task }}</span></li>
                    @endforeach
                </ul>
            </div>
        </div>
        <form class="row" wire:submit="add">
            <label class="visually-hidden" for="task">New task</label>
            <input class="input {{ $errors->has('task') ? 'input-error' : '' }}" id="task" wire:model="task" placeholder="New task">
            <button type="submit" class="btn btn-primary" id="add-task">Add</button>
        </form>
        @error('task')<p class="field-error">{{ $message }}</p>@enderror
    </div>
</div>
