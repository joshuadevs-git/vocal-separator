import { Head } from '@inertiajs/react';
import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import FlowBackground from '@/Components/FlowBackground';

interface AudioStatus {
    id: string;
    status: string;
    progress: number;
    message: string;
    error: string | null;
    vocals_url: string | null;
    instrumental_url: string | null;
}

const stages = [
    { name: 'Uploading', description: 'Sending your audio file', threshold: 1 },
    { name: 'Converting', description: 'Preparing audio for AI', threshold: 20 },
    { name: 'Finalizing', description: 'Preparing your results', threshold: 90 },
];

const waveformBars = [
    25, 45, 70, 40, 85, 55, 35, 75, 95, 50,
    30, 65, 90, 45, 70, 35, 80, 55, 100, 40,
    65, 85, 30, 60, 95, 45, 75, 35, 55, 80,
    40, 70, 90, 50, 30, 65, 85, 45, 75, 55,
];

const glass =
    'border border-white/10 bg-white/[0.04] backdrop-blur-xl shadow-[0_8px_40px_rgba(30,20,90,0.35)]';

const primaryButton =
    'bg-gradient-to-r from-indigo-600 to-blue-500 shadow-[0_0_24px_rgba(79,70,229,0.45)] transition hover:from-indigo-500 hover:to-blue-400 hover:shadow-[0_0_32px_rgba(99,102,241,0.65)]';

function ResultCard({
    title,
    description,
    url,
    icon,
    color,
}: {
    title: string;
    description: string;
    url: string;
    icon: string;
    color: string;
}) {
    return (
        <div className={`group overflow-hidden rounded-2xl ${glass} transition duration-300 hover:border-indigo-400/50`}>
            <div className="p-6">
                <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/10 text-2xl">
                        {icon}
                    </div>

                    <span className="rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-400">
                        Ready
                    </span>
                </div>

                <h4 className="mt-5 text-xl font-bold">{title}</h4>
                <p className="mt-1 text-sm text-gray-400">{description}</p>

                <div className="mt-6 flex h-12 items-center justify-center gap-1 overflow-hidden rounded-lg bg-black/30 px-3">
                    {waveformBars.map((height, index) => (
                        <div
                            key={index}
                            className={`w-1 rounded-full ${color}`}
                            style={{
                                height: `${height}%`,
                                opacity: 0.45 + height / 200,
                            }}
                        />
                    ))}
                </div>

                <div className="mt-6">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
                        Audio Preview
                    </p>

                    <audio controls preload="metadata" src={url} className="w-full">
                        Your browser does not support audio playback.
                    </audio>
                </div>

                <a
                    href={`${url}?download=1`}
                    download
                    className={`mt-6 flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold ${primaryButton}`}
                >
                    <span>↓</span>
                    Download {title}
                </a>
            </div>
        </div>
    );
}

export default function Dashboard() {
    const [audioFile, setAudioFile] = useState<File | null>(null);
    const [error, setError] = useState('');
    const [uploading, setUploading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [uploadMessage, setUploadMessage] = useState('');
    const [progress, setProgress] = useState(0);
    const [processingMessage, setProcessingMessage] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [completed, setCompleted] = useState(false);

    const [vocalsUrl, setVocalsUrl] = useState('');
    const [instrumentalUrl, setInstrumentalUrl] = useState('');

    const fileInputRef = useRef<HTMLInputElement>(null);
    const uploaderRef = useRef<HTMLElement>(null);
    const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;

            if (pollingRef.current) {
                clearTimeout(pollingRef.current);
            }
        };
    }, []);

    const stopPolling = () => {
        if (pollingRef.current) {
            clearTimeout(pollingRef.current);
            pollingRef.current = null;
        }
    };

    const selectFile = (file?: File) => {
        if (!file || uploading || processing) return;

        const extension = file.name.split('.').pop()?.toLowerCase();

        if (!extension || !['mp3', 'mp4'].includes(extension)) {
            setError('Unsupported file format. Please select an MP3 or MP4 file.');
            return;
        }

        if (file.size > 100 * 1024 * 1024) {
            setError('Your file is too large. Maximum file size is 100 MB.');
            return;
        }

        if (file.size === 0) {
            setError('The selected file is empty.');
            return;
        }

        setError('');
        setUploadMessage('');
        setVocalsUrl('');
        setInstrumentalUrl('');
        setProgress(0);
        setCompleted(false);
        setProcessingMessage('');
        setAudioFile(file);

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        selectFile(event.target.files?.[0]);
    };

    const handleDrop = (event: React.DragEvent<HTMLElement>) => {
        event.preventDefault();
        setIsDragging(false);
        selectFile(event.dataTransfer.files?.[0]);
    };

    const handleRemoveFile = () => {
        if (uploading || processing) return;

        setAudioFile(null);
        setError('');
        setUploadMessage('');
        setVocalsUrl('');
        setInstrumentalUrl('');
        setProgress(0);
        setProcessingMessage('');
        setCompleted(false);

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleReset = () => {
        if (uploading || processing) return;

        stopPolling();
        handleRemoveFile();
        setIsDragging(false);

        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const scrollToUploader = () => {
        uploaderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const checkStatus = async (url: string) => {
        try {
            const response = await axios.get<AudioStatus>(url);
            const data = response.data;

            if (!mountedRef.current) return;

            setProgress(data.progress);
            setProcessingMessage(data.message);

            if (data.status === 'completed') {
                stopPolling();
                setUploading(false);
                setProcessing(false);
                setCompleted(true);
                setProgress(100);
                setUploadMessage(data.message);
                setVocalsUrl(data.vocals_url ?? '');
                setInstrumentalUrl(data.instrumental_url ?? '');
                return;
            }

            if (data.status === 'failed') {
                stopPolling();
                setUploading(false);
                setProcessing(false);
                setError(data.error || 'Audio separation failed.');
                return;
            }

            pollingRef.current = setTimeout(() => {
                checkStatus(url);
            }, 2000);
        } catch (err: any) {
            if (!mountedRef.current) return;

            stopPolling();
            setUploading(false);
            setProcessing(false);

            setError(
                err.response?.data?.message ||
                    'Could not check processing status. Please try again.'
            );
        }
    };

    const handleUpload = async () => {
        if (!audioFile) {
            setError('Please select an audio file first.');
            return;
        }

        const formData = new FormData();
        formData.append('audio', audioFile);

        stopPolling();

        setUploading(true);
        setProcessing(false);
        setCompleted(false);
        setProgress(0);
        setProcessingMessage('Uploading your audio...');
        setUploadMessage('');
        setError('');
        setVocalsUrl('');
        setInstrumentalUrl('');

        try {
            const response = await axios.post('/upload-audio', formData);

            if (!mountedRef.current) return;

            setProcessing(true);
            setProcessingMessage(response.data.message);

            const statusUrl =
                response.data.status_url || `/audio-status/${response.data.id}`;

            await checkStatus(statusUrl);
        } catch (err: any) {
            if (!mountedRef.current) return;

            setUploading(false);
            setProcessing(false);

            setError(
                err.response?.data?.message ||
                    err.message ||
                    'Upload failed. Please try again.'
            );
        }
    };

    const formatFileSize = (size: number) => {
        if (size >= 1024 * 1024) {
            return `${(size / (1024 * 1024)).toFixed(2)} MB`;
        }

        return `${(size / 1024).toFixed(2)} KB`;
    };

    const currentStageIndex = stages.reduce((current, stage, index) => {
        return progress >= stage.threshold ? index : current;
    }, 0);

    const busy = uploading || processing;

    return (
        <>
            <Head title="Vocal Separator - AI Audio Studio">
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link
                    href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600;700&display=swap"
                    rel="stylesheet"
                />
            </Head>

            <div
                className="relative min-h-screen overflow-x-hidden bg-[#05040f] text-white"
                style={{ fontFamily: "'Chakra Petch', system-ui, sans-serif" }}
            >
                {/* Ambient background glows */}
                <div className="pointer-events-none fixed inset-0 -z-0">
                    <div className="absolute -left-40 top-0 h-[520px] w-[520px] rounded-full bg-indigo-700/20 blur-[140px]" />
                    <div className="absolute -right-40 top-1/3 h-[480px] w-[480px] rounded-full bg-fuchsia-700/15 blur-[140px]" />
                    <div className="absolute bottom-0 left-1/3 h-[420px] w-[420px] rounded-full bg-blue-700/15 blur-[140px]" />
                </div>

                {/* Header */}
                <header className="sticky top-0 z-30 border-b border-white/10 bg-[#05040f]/70 px-5 py-4 backdrop-blur-xl sm:px-8">
                    <div className="mx-auto flex max-w-7xl items-center justify-between">
                        <div className="flex items-center gap-2 text-xl font-bold tracking-wide">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-blue-500 text-sm shadow-[0_0_18px_rgba(99,102,241,0.7)]">
                                ♪
                            </span>
                            <span>
                                Vocal<span className="text-indigo-400">Separator</span>
                            </span>
                        </div>

                        {/* <nav className="hidden items-center gap-8 text-sm text-gray-400 md:flex">
                            <a href="#uploader" className="transition hover:text-white">Studio</a>
                            <a href="#features" className="transition hover:text-white">Features</a>
                            <a href="#how" className="transition hover:text-white">How it works</a>
                        </nav> */}

                    </div>
                </header>

                <main className="relative z-10">
                    {/* Hero with uploader */}
                    <section className="relative flex min-h-[calc(100vh-73px)] items-center justify-center overflow-hidden px-5 py-12">
                        <FlowBackground className="pointer-events-none absolute inset-0" />

                        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,#05040f_85%)]" />

                        <div className="relative w-full max-w-3xl text-center">
                            {/* <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-500/5 px-4 py-2 text-xs tracking-widest text-indigo-300 backdrop-blur">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
                                AI POWERED AUDIO SEPARATION
                            </div> */}

                            <h1 className="text-4xl font-bold uppercase leading-tight tracking-tight drop-shadow-[0_4px_30px_rgba(0,0,0,0.8)] sm:text-5xl md:text-6xl">
                                Separate Music with{' '}
                                <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
                                    AI
                                </span>
                            </h1>

                            <input
                                type="file"
                                ref={fileInputRef}
                                accept=".mp3,.mp4,audio/mpeg,video/mp4"
                                className="hidden"
                                onChange={handleFileChange}
                            />

                            {/* Uploader */}
                            <section
                                id="uploader"
                                ref={uploaderRef}
                                onDragOver={(event) => {
                                    event.preventDefault();

                                    if (!busy) {
                                        setIsDragging(true);
                                    }
                                }}
                                onDragLeave={(event) => {
                                    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                                        setIsDragging(false);
                                    }
                                }}
                                onDrop={handleDrop}
                                onClick={() => {
                                    if (!busy && !audioFile) {
                                        fileInputRef.current?.click();
                                    }
                                }}
                                className={`mt-8 scroll-mt-24 rounded-3xl border-2 border-dashed p-6 text-center backdrop-blur-xl transition-all duration-300 sm:p-8 ${
                                    isDragging
                                        ? 'scale-[1.01] border-indigo-400 bg-indigo-500/20'
                                        : 'border-indigo-500/40 bg-[#05040f]/55 hover:border-indigo-400'
                                } ${!audioFile && !busy ? 'cursor-pointer' : ''}`}
                            >
                                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-400/20 bg-indigo-500/10 text-3xl shadow-[0_0_30px_rgba(99,102,241,0.25)]">
                                    {completed ? '✓' : audioFile ? '🎧' : '🎵'}
                                </div>

                                <h3 className="text-xl font-semibold sm:text-2xl">
                                    {isDragging
                                        ? 'Drop your file here!'
                                        : completed
                                            ? 'Your audio is ready!'
                                            : audioFile
                                                ? 'Your audio is ready'
                                                : 'Drag and drop your audio'}
                                </h3>

                                <p className="mt-2 text-sm text-gray-400">
                                    {audioFile
                                        ? 'Your selected file is ready for separation.'
                                        : 'Drag your MP3 or MP4 file here, or browse your computer.'}
                                </p>

                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        fileInputRef.current?.click();
                                    }}
                                    disabled={busy}
                                    className={`mt-5 rounded-xl px-8 py-3 font-semibold disabled:opacity-50 ${primaryButton}`}
                                >
                                    Browse Files
                                </button>

                                {audioFile && (
                                    <div className="mx-auto mt-6 max-w-md rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
                                        <div className="flex items-center justify-center gap-2 text-green-400">
                                            <span>✓</span>
                                            <span className="font-semibold">File selected</span>
                                        </div>

                                        <p className="mt-3 break-all text-sm text-white">
                                            {audioFile.name}
                                        </p>

                                        <p className="mt-2 text-xs text-gray-400">
                                            {formatFileSize(audioFile.size)}
                                        </p>

                                        <div className="mt-5 flex flex-wrap justify-center gap-3">
                                            <button
                                                type="button"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    handleRemoveFile();
                                                }}
                                                disabled={busy}
                                                className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                                            >
                                                Remove File
                                            </button>

                                            <button
                                                type="button"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    handleUpload();
                                                }}
                                                disabled={busy}
                                                className={`rounded-lg px-6 py-2 font-semibold disabled:opacity-50 ${primaryButton}`}
                                            >
                                                {busy ? 'Processing...' : 'Upload and Separate'}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {busy && (
                                    <div
                                        onClick={(event) => event.stopPropagation()}
                                        className="mx-auto mt-8 max-w-lg rounded-2xl border border-indigo-400/20 bg-[#0d0b1f]/80 p-6 text-left backdrop-blur"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div>
                                                <p className="text-xs font-semibold tracking-wider text-indigo-300">
                                                    AI PROCESSING
                                                </p>

                                                <p className="mt-2 text-sm text-gray-300">
                                                    {processingMessage || 'Preparing your audio...'}
                                                </p>
                                            </div>

                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/20">
                                                <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-300" />
                                            </div>
                                        </div>

                                        <div className="mt-6 h-3 w-full overflow-hidden rounded-full bg-white/10">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-indigo-700 via-blue-500 to-fuchsia-400 shadow-[0_0_14px_rgba(99,102,241,0.8)] transition-all duration-700"
                                                style={{ width: `${progress}%` }}
                                            />
                                        </div>

                                        <div className="mt-3 flex items-center justify-between">
                                            <span className="text-sm text-gray-400">
                                                Processing progress
                                            </span>

                                            <span className="text-lg font-bold text-indigo-300">
                                                {progress}%
                                            </span>
                                        </div>

                                        <div className="mt-7 space-y-4">
                                            {stages.map((stage, index) => {
                                                const active = index === currentStageIndex;

                                                const done =
                                                    progress >=
                                                    (index === 0 ? 20 : index === 1 ? 50 : index === 2 ? 90 : 100);

                                                return (
                                                    <div key={stage.name} className="flex items-center gap-3">
                                                        <div
                                                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                                                                done
                                                                    ? 'bg-green-500/20 text-green-400'
                                                                    : active
                                                                        ? 'animate-pulse bg-indigo-500/20 text-indigo-300'
                                                                        : 'bg-white/5 text-gray-500'
                                                            }`}
                                                        >
                                                            {done ? '✓' : index + 1}
                                                        </div>

                                                        <div>
                                                            <p
                                                                className={`text-sm font-semibold ${
                                                                    active
                                                                        ? 'text-indigo-300'
                                                                        : done
                                                                            ? 'text-green-400'
                                                                            : 'text-gray-500'
                                                                }`}
                                                            >
                                                                {stage.name}
                                                            </p>

                                                            <p className="text-xs text-gray-500">
                                                                {stage.description}
                                                            </p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        <p className="mt-6 text-center text-xs text-gray-500">
                                            Please keep this page open while your audio is processing.
                                        </p>
                                    </div>
                                )}

                                {completed && !busy && (
                                    <div className="mx-auto mt-6 max-w-md rounded-xl border border-green-500/20 bg-green-500/5 p-5">
                                        <div className="text-3xl text-green-400">✓</div>

                                        <p className="mt-2 font-semibold text-green-400">
                                            {uploadMessage || 'Separation completed successfully!'}
                                        </p>

                                        <p className="mt-1 text-sm text-gray-400">
                                            Your audio tracks are ready below.
                                        </p>
                                    </div>
                                )}

                                {error && (
                                    <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400">
                                        {error}
                                    </div>
                                )}

                                <p className="mt-4 text-xs text-gray-500">
                                    Supported formats: MP3, MP4 · Maximum size: 100 MB
                                </p>
                            </section>
                        </div>
                    </section>

                    <div className="mx-auto max-w-5xl px-5 pb-16 sm:px-6">
                        {/* Results */}
                        {(vocalsUrl || instrumentalUrl) && (
                            <section className="mt-14">
                                <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
                                    <div>
                                        <p className="text-sm font-medium tracking-wider text-indigo-400">
                                            YOUR OUTPUT
                                        </p>

                                        <h3 className="mt-2 text-2xl font-bold sm:text-3xl">
                                            Separation Results
                                        </h3>

                                        <p className="mt-2 text-sm text-gray-400">
                                            Listen to your tracks or download them.
                                        </p>
                                    </div>

                                    <span className="rounded-full border border-green-500/20 bg-green-500/5 px-4 py-2 text-xs text-green-400">
                                        ✓ Processing complete
                                    </span>
                                </div>

                                {audioFile && (
                                    <div className={`mb-6 rounded-xl p-4 ${glass}`}>
                                        <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                                            Original audio
                                        </p>

                                        <p className="mt-2 break-all text-sm font-medium text-white">
                                            {audioFile.name}
                                        </p>

                                        <p className="mt-1 text-xs text-gray-400">
                                            {formatFileSize(audioFile.size)}
                                        </p>
                                    </div>
                                )}

                                <div className="grid gap-6 md:grid-cols-2">
                                    {vocalsUrl && (
                                        <ResultCard
                                            title="Vocals"
                                            description="Your isolated vocal track."
                                            url={vocalsUrl}
                                            icon="🎤"
                                            color="bg-indigo-400"
                                        />
                                    )}

                                    {instrumentalUrl && (
                                        <ResultCard
                                            title="Instrumental"
                                            description="Your music without the vocals."
                                            url={instrumentalUrl}
                                            icon="🎹"
                                            color="bg-fuchsia-400"
                                        />
                                    )}
                                </div>

                                <div className={`mt-8 flex flex-col items-center justify-center rounded-2xl p-7 text-center ${glass}`}>
                                    <div className="text-3xl">🎉</div>

                                    <h3 className="mt-3 text-xl font-bold">Ready for another song?</h3>

                                    <p className="mt-2 text-sm text-gray-400">
                                        Start a new separation whenever you're ready.
                                    </p>

                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        className={`mt-5 rounded-xl px-7 py-3 font-semibold ${primaryButton}`}
                                    >
                                        + Separate Another Audio
                                    </button>
                                </div>
                            </section>
                        )}

                        {/* Features */}
                        <section id="features" className="mt-20">
                            <div className="mb-6 text-center">
                                <p className="text-xs font-semibold tracking-widest text-indigo-400">
                                    TWO SEPARATE TRACKS
                                </p>

                                <h3 className="mt-2 text-2xl font-bold sm:text-3xl">
                                    What You <span className="text-indigo-400">Get</span>
                                </h3>
                            </div>

                            <div className="grid gap-5 sm:grid-cols-2">
                                <div className={`rounded-2xl p-6 transition hover:-translate-y-1 hover:border-indigo-400/50 ${glass}`}>
                                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/10 text-2xl">
                                        🎤
                                    </div>

                                    <h4 className="mt-4 text-lg font-semibold">Vocals</h4>

                                    <p className="mt-2 text-sm leading-6 text-gray-400">
                                        Isolate the singer's voice from the original music.
                                        Perfect for vocal practice and acapella experiments.
                                    </p>
                                </div>

                                <div className={`rounded-2xl p-6 transition hover:-translate-y-1 hover:border-fuchsia-400/50 ${glass}`}>
                                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/10 text-2xl">
                                        🎹
                                    </div>

                                    <h4 className="mt-4 text-lg font-semibold">Instrumental</h4>

                                    <p className="mt-2 text-sm leading-6 text-gray-400">
                                        Remove the vocals and keep the music.
                                        Useful for karaoke and instrumental practice.
                                    </p>
                                </div>
                            </div>
                        </section>


                        <footer className="mt-20 border-t border-white/10 pt-8 text-center">
                            <h3 className="font-bold">
                                Vocal<span className="text-indigo-400">Separator</span>
                            </h3>

                            <p className="mt-2 text-xs text-gray-600">
                                Powered by AI audio separation technology.
                            </p>
                        </footer>
                    </div>
                </main>
            </div>
        </>
    );
}