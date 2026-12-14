<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessAudioSeparation;
use App\Models\AudioSeparation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AudioController extends Controller
{
    public function upload(Request $request)
    {
        $request->validate([
            'audio' => [
                'required',
                'file',
                'mimes:mp3,mp4',
                'max:102400',
            ],
        ]);

        // Generate unique ID.
        $id = (string) Str::uuid();

        // Save uploaded audio.
        $extension = strtolower(
            $request->file('audio')->getClientOriginalExtension()
        );

        $inputPath = $request->file('audio')->storeAs(
            'audio_uploads',
            $id . '.' . $extension,
            'local'
        );

        // Create database record.
        AudioSeparation::create([
            'uuid' => $id,
            'original_filename' => $request->file('audio')->getClientOriginalName(),
            'status' => 'queued',
            'progress' => 0,
        ]);

        // Send processing job to background queue.
        ProcessAudioSeparation::dispatch($id, $inputPath);

        return response()->json([
            'success' => true,
            'message' => 'Audio uploaded. Processing has started.',
            'id' => $id,
            'status_url' => route('audio.status', ['id' => $id]),
        ], 202);
    }

    // Get current processing status.
    public function status(string $id)
    {
        $audio = AudioSeparation::where('uuid', $id)->firstOrFail();

        return response()->json([
            'id' => $audio->uuid,
            'status' => $audio->status,
            'progress' => $audio->progress,
            'message' => match ($audio->status) {
                'queued' => 'Waiting for processing...',
                'converting' => 'Converting your audio...',
                'separating' => 'AI is separating vocals and instrumental...',
                'generating' => 'Preparing your audio results...',
                'completed' => 'Audio separation completed successfully!',
                'failed' => 'Audio separation failed.',
                default => 'Processing your audio...',
            },
            'error' => $audio->error_message,
            'vocals_url' => $audio->status === 'completed'
                ? route('audio.result', [
                    'id' => $id,
                    'type' => 'vocals',
                ])
                : null,
            'instrumental_url' => $audio->status === 'completed'
                ? route('audio.result', [
                    'id' => $id,
                    'type' => 'instrumental',
                ])
                : null,
        ]);
    }

    // Play or download separated audio.
    public function result(string $id, string $type)
    {
        if (
            !Str::isUuid($id) ||
            !in_array($type, ['vocals', 'instrumental'])
        ) {
            abort(404);
        }

        $filename = $type === 'vocals'
            ? 'vocals.wav'
            : 'no_vocals.wav';

        $path = Storage::disk('local')->path(
            "audio_results/{$id}/htdemucs/{$id}_converted/{$filename}"
        );

        if (!file_exists($path)) {
            abort(404);
        }

        if (request()->boolean('download')) {
            return response()->download($path, $filename);
        }

        return response()->file($path, [
            'Content-Type' => 'audio/wav',
        ]);
    }
}
