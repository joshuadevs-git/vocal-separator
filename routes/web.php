<?php

use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use App\Http\Controllers\AudioController;

Route::get('/', function () {
    return Inertia::render('Dashboard');
})->name('dashboard');

Route::post('/upload-audio', [AudioController::class, 'upload'])
    ->name('audio.upload');

Route::get('/audio-status/{id}', [AudioController::class, 'status'])
    ->name('audio.status');

Route::get('/audio-results/{id}/{type}', [AudioController::class, 'result'])
    ->name('audio.result');

require __DIR__.'/auth.php';