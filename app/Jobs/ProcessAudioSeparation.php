<?php

namespace App\Jobs;

use App\Models\AudioSeparation;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;
use RuntimeException;

class ProcessAudioSeparation implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 1200;
    public int $tries = 1;

    public function __construct(
        public string $id,
        public string $inputPath
    ) {}

    public function handle(): void
    {
        $fullInputPath = Storage::disk('local')->path($this->inputPath);

        $outputDirectory = Storage::disk('local')->path(
            'audio_results/' . $this->id
        );

        $filename = $this->id . '_converted';

        $resultDirectory = $outputDirectory
            . DIRECTORY_SEPARATOR . 'htdemucs'
            . DIRECTORY_SEPARATOR . $filename;

        $vocals = $resultDirectory . DIRECTORY_SEPARATOR . 'vocals.wav';
        $instrumental = $resultDirectory . DIRECTORY_SEPARATOR . 'no_vocals.wav';

        // Reuse existing results.
        if (file_exists($vocals) && file_exists($instrumental)) {
            $this->updateStatus('completed', 100);
            return;
        }

        if (!file_exists($fullInputPath)) {
            throw new RuntimeException('Uploaded audio file not found.');
        }

        $this->updateStatus('converting', 20);

        $windowsEnv = array_merge($_SERVER, $_ENV, [
            'SYSTEMROOT' => getenv('SYSTEMROOT') ?: 'C:\\Windows',
            'WINDIR' => getenv('WINDIR') ?: 'C:\\Windows',
            'PATH' => getenv('PATH') ?: '',
            'TEMP' => getenv('TEMP') ?: 'C:\\Windows\\Temp',
            'TMP' => getenv('TMP') ?: 'C:\\Windows\\Temp',
        ]);

        $process = new Process(
            [
                base_path('.venv/Scripts/python.exe'),
                base_path('separate.py'),
                $fullInputPath,
                $outputDirectory,
            ],
            base_path(),
            $windowsEnv
        );

        $process->setTimeout(1200);

        $stage = 'converting';
        $separationStartedAt = null;
        $lastUpdate = 0;
        $lastProgress = 50;

        // Start the Python process asynchronously.
        $process->start(function ($type, $buffer) use (
            &$stage,
            &$separationStartedAt
        ) {
            if (
                str_contains($buffer, 'Separating vocals')
                && $stage !== 'separating'
            ) {
                $stage = 'separating';
                $separationStartedAt = microtime(true);

                $this->updateStatus('separating', 50);
            }
        });

        // Update estimated progress while Demucs is running.
        while ($process->isRunning()) {

            if ($stage === 'separating' && $separationStartedAt !== null) {

                $elapsed = microtime(true) - $separationStartedAt;

                // Gradually increase from 50% to 84%.
                // Estimated separation duration: 180 seconds.
                $estimatedProgress = 50 + (int) floor(
                    min($elapsed / 180, 1) * 34
                );

                // Update the database only when progress changes.
                if (
                    $estimatedProgress > $lastProgress
                    && microtime(true) - $lastUpdate >= 5
                ) {
                    $lastProgress = $estimatedProgress;
                    $lastUpdate = microtime(true);

                    $this->updateStatus(
                        'separating',
                        $estimatedProgress
                    );
                }
            }

            usleep(500000);
        }

        $process->wait();

        if (!$process->isSuccessful()) {
            throw new RuntimeException(
                $process->getErrorOutput()
                ?: $process->getOutput()
                ?: 'Audio separation failed.'
            );
        }

        clearstatcache();

        if (!file_exists($vocals) || !file_exists($instrumental)) {
            throw new RuntimeException(
                "Audio result files are missing. Checked: {$resultDirectory}"
            );
        }

        $this->updateStatus('generating', 90);

        $this->updateStatus('completed', 100);
    }

    private function updateStatus(string $stage, int $progress): void
    {
        AudioSeparation::where('uuid', $this->id)->update([
            'status' => $stage,
            'progress' => $progress,
            'error_message' => null,
        ]);
    }

    public function failed(?\Throwable $exception): void
    {
        AudioSeparation::where('uuid', $this->id)->update([
            'status' => 'failed',
            'progress' => 0,
            'error_message' => $exception?->getMessage()
                ?? 'Audio separation failed.',
        ]);
    }
}
