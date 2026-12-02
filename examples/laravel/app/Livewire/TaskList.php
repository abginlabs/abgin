<?php

namespace App\Livewire;

use Livewire\Component;

/** Tasks kept in the component's state; enough to show morphing, validation, and browser events. */
class TaskList extends Component
{
    public string $task = '';

    /** @var list<string> */
    public array $open = ['Write the release notes', 'Review the patch'];

    /** @var list<string> */
    public array $done = [];

    public function add(): void
    {
        $this->validate(['task' => 'required|string|max:80']);
        $this->open[] = $this->task;
        $this->task = '';
        $this->dispatch('notify', message: 'Task added.');
    }

    public function complete(int $index): void
    {
        if (! isset($this->open[$index])) {
            return;
        }
        $this->done[] = $this->open[$index];
        array_splice($this->open, $index, 1);
    }

    public function render()
    {
        return view('livewire.task-list');
    }
}
