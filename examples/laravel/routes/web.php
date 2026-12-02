<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::view('/', 'home')->name('home');
Route::view('/settings', 'settings')->name('settings');
Route::post('/settings', function (Request $request) {
    $request->validate(['name' => 'required|string|min:2']);

    return redirect()->route('settings');
});
