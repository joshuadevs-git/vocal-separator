import argparse
import subprocess
import sys
import os
from pathlib import Path

FFMPEG_PATH = r"C:\Users\joshu\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe"

# CPU optimization
CPU_THREADS = "10"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input_file")
    parser.add_argument("output_dir")
    args = parser.parse_args()

    input_file = Path(args.input_file).resolve()
    output_dir = Path(args.output_dir).resolve()

    # Check input file
    if not input_file.exists():
        raise FileNotFoundError(
            f"Input file not found: {input_file}"
        )

    # Check FFmpeg
    if not Path(FFMPEG_PATH).exists():
        raise FileNotFoundError(
            f"FFmpeg not found: {FFMPEG_PATH}"
        )

    output_dir.mkdir(parents=True, exist_ok=True)

    wav_file = output_dir / f"{input_file.stem}_converted.wav"

    # Convert audio
    print("Converting audio...", flush=True)

    subprocess.run([
        FFMPEG_PATH,
        "-y",
        "-i", str(input_file),
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", "44100",
        "-ac", "2",
        str(wav_file)
    ], check=True)

    # CPU optimization
    print("Preparing CPU optimization...", flush=True)

    demucs_env = os.environ.copy()
    demucs_env["OMP_NUM_THREADS"] = CPU_THREADS
    demucs_env["MKL_NUM_THREADS"] = CPU_THREADS

    print(
        f"Starting Demucs with {CPU_THREADS} CPU threads...",
        flush=True
    )

    # Separate vocals and instrumental
    print("Separating vocals and instrumental...", flush=True)

    subprocess.run([
        sys.executable,
        "-m", "demucs",
        "-d", "cpu",
        "--shifts", "0",
        "--two-stems", "vocals",
        "-o", str(output_dir),
        str(wav_file)
    ], check=True, env=demucs_env)

    # Locate generated files
    result_dir = (
        output_dir
        / "htdemucs"
        / wav_file.stem
    )

    vocals = result_dir / "vocals.wav"
    instrumental = result_dir / "no_vocals.wav"

    # Check results
    if not vocals.exists() or not instrumental.exists():
        raise FileNotFoundError(
            "Separation output files are missing."
        )

    print("\nSEPARATION_SUCCESS", flush=True)
    print(f"VOCALS={vocals}", flush=True)
    print(f"INSTRUMENTAL={instrumental}", flush=True)


if __name__ == "__main__":
    main()
