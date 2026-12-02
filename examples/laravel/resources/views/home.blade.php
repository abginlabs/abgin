<x-layouts.app title="Tasks">
    <h1>Tasks</h1>
    <livewire:task-list />

    <button type="button" class="btn btn-error btn-outline" command="show-modal" commandfor="archive" id="open-archive">
        Archive all tasks
    </button>
    <dialog class="modal" id="archive" aria-labelledby="archive-title">
        <form class="modal-box" method="dialog">
            <h2 class="modal-title" id="archive-title">Archive all tasks?</h2>
            <p>Archived tasks can be restored for 30 days.</p>
            <div class="modal-actions">
                <button type="submit" class="btn btn-ghost">Cancel</button>
                <button type="submit" class="btn btn-primary">Archive</button>
            </div>
        </form>
    </dialog>
</x-layouts.app>
