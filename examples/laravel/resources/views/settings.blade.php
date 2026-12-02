<x-layouts.app title="Settings">
    <h1>Settings</h1>
    <form class="card" method="post" action="{{ route('settings') }}">
        @csrf
        <div class="card-body">
            <div class="field">
                <label class="field-label" for="name">Name</label>
                <input class="input" id="name" name="name" value="{{ old('name', 'Ada') }}" required
                       @error('name') aria-invalid="true" aria-describedby="name-error" @enderror>
                @error('name')<p class="field-error" id="name-error">{{ $message }}</p>@enderror
            </div>
            <label class="row"><input class="toggle" type="checkbox" name="digest" checked> Weekly digest</label>
            <div class="card-actions"><button type="submit" class="btn btn-primary">Save</button></div>
        </div>
    </form>
</x-layouts.app>
