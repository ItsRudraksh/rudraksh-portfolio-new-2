"""Cinematic 14.000s stereo soundtrack generator for a luxury keyboard macro film.

Generates 'mix.wav' (48 kHz, 16-bit PCM, stereo) using stdlib + numpy
(with optional scipy.signal acceleration when available).
"""

import math
import wave
import numpy as np

try:
    from scipy import signal as sp_signal
    HAS_SCIPY = True
except ImportError:
    sp_signal = None
    HAS_SCIPY = False

SR = 48000
DURATION = 14.0
N = int(round(SR * DURATION))  # 672000 samples


def db_to_lin(db: float) -> float:
    return 10.0 ** (db / 20.0)


def place(buf: np.ndarray, sig: np.ndarray, t_sec: float, gain: float = 1.0, pan: float = 0.0) -> None:
    """Mix mono or stereo signal into stereo buffer at t_sec with constant-power pan (-1..1)."""
    if sig.size == 0:
        return
    N = len(buf)
    start = int(round(t_sec * SR))
    end = start + len(sig)
    if end <= 0 or start >= N:
        return
    s0 = max(0, -start)
    s1 = len(sig) - max(0, end - N)
    b0 = max(0, start)
    b1 = min(N, end)
    if sig.ndim == 1:
        p = np.clip(pan, -1.0, 1.0)
        theta = (p + 1.0) * 0.25 * math.pi
        g_l = math.cos(theta) * gain
        g_r = math.sin(theta) * gain
        chunk = sig[s0:s1]
        buf[b0:b1, 0] += chunk * g_l
        buf[b0:b1, 1] += chunk * g_r
    else:
        buf[b0:b1] += sig[s0:s1] * gain


def fft_eq(sig: np.ndarray, low_cut: float = 0.0, high_cut: float = 0.0, order: int = 4) -> np.ndarray:
    """Zero-phase Butterworth-magnitude spectral shaping via rfft/irfft."""
    n = len(sig)
    if n < 8:
        return sig
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    mag = np.ones_like(freqs)
    if low_cut > 0.0:
        with np.errstate(divide="ignore", invalid="ignore"):
            ratio = np.where(freqs > 0.0, low_cut / np.maximum(freqs, 1e-6), 1e6)
            mag *= 1.0 / np.sqrt(1.0 + ratio ** (2 * order))
        mag[0] = 0.0
    if high_cut > 0.0:
        mag *= 1.0 / np.sqrt(1.0 + (freqs / high_cut) ** (2 * order))
    if sig.ndim == 1:
        return np.fft.irfft(np.fft.rfft(sig) * mag, n=n)
    out = np.empty_like(sig)
    for ch in range(sig.shape[1]):
        out[:, ch] = np.fft.irfft(np.fft.rfft(sig[:, ch]) * mag, n=n)
    return out


def fft_bandpass(sig: np.ndarray, f_lo: float, f_hi: float, order: int = 3) -> np.ndarray:
    return fft_eq(sig, low_cut=f_lo, high_cut=f_hi, order=order)


def apply_biquad_lp(sig: np.ndarray, fc: float, q: float = 0.707) -> np.ndarray:
    """Static lowpass using scipy.signal if available, else FFT lowpass."""
    if HAS_SCIPY and sp_signal is not None:
        wn = min(0.98, max(1e-4, fc / (0.5 * SR)))
        sos = sp_signal.butter(2, wn, btype="low", output="sos")
        return sp_signal.sosfilt(sos, sig, axis=0)
    return fft_eq(sig, high_cut=fc, order=2)


def exp_env(n: int, attack_s: float, decay_s: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    att = 1.0 - np.exp(-t / max(1e-4, attack_s))
    dec = np.exp(-t / max(1e-4, decay_s))
    return att * dec


def smooth_edges(sig: np.ndarray, fade_in_s: float = 0.005, fade_out_s: float = 0.015) -> np.ndarray:
    out = sig.copy()
    n_in = min(len(out), int(fade_in_s * SR))
    n_out = min(len(out), int(fade_out_s * SR))
    if n_in > 0:
        w_in = 0.5 * (1.0 - np.cos(np.pi * np.arange(n_in) / n_in))
        out[:n_in] *= w_in[:, None] if out.ndim == 2 else w_in
    if n_out > 0:
        w_out = 0.5 * (1.0 + np.cos(np.pi * np.arange(n_out) / n_out))
        out[-n_out:] *= w_out[:, None] if out.ndim == 2 else w_out
    return out


def make_reverb_ir(rng: np.random.Generator, dur_s: float = 1.75, rt60_low: float = 1.5, rt60_high: float = 0.65) -> np.ndarray:
    """Create a smooth stereo velvet-noise room impulse response with HF damping."""
    n_ir = int(dur_s * SR)
    ir = np.zeros((n_ir, 2), dtype=np.float64)
    t = np.arange(n_ir, dtype=np.float64) / SR

    # Early reflections (luxury studio chamber)
    er_taps = [
        (0.011, 0.42, -0.35), (0.017, 0.36, 0.40), (0.024, 0.30, -0.55),
        (0.031, 0.25, 0.60), (0.043, 0.20, -0.25), (0.058, 0.16, 0.30),
    ]
    for td, amp, pan in er_taps:
        idx = int(td * SR)
        if idx < n_ir:
            theta = (pan + 1.0) * 0.25 * math.pi
            ir[idx, 0] += amp * math.cos(theta)
            ir[idx, 1] += amp * math.sin(theta)

    # Diffuse late tail using sparse velvet noise + frequency-dependent decay
    step = 28
    for ch in range(2):
        grid = np.arange(int(0.035 * SR), n_ir, step)
        jitter = rng.integers(0, step, size=len(grid))
        pos = np.clip(grid + jitter, 0, n_ir - 1)
        signs = rng.choice([-1.0, 1.0], size=len(pos))
        ir[pos, ch] += signs * 0.12

    low_band = fft_eq(ir, high_cut=1600.0, order=2) * np.exp(-6.91 * t[:, None] / rt60_low)
    high_band = fft_eq(ir, low_cut=1600.0, high_cut=9500.0, order=2) * np.exp(-6.91 * t[:, None] / rt60_high)
    out = low_band + high_band
    out = smooth_edges(out, fade_in_s=0.002, fade_out_s=0.15)
    norm = np.sqrt(np.mean(np.sum(out ** 2, axis=0))) + 1e-12
    return out / (norm * 22.0)


def fft_convolve_stereo(sig: np.ndarray, ir: np.ndarray) -> np.ndarray:
    n_out = len(sig) + len(ir) - 1
    nfft = 1 << (n_out - 1).bit_length()
    out = np.zeros((len(sig), 2), dtype=np.float64)
    for ch in range(2):
        S = np.fft.rfft(sig[:, ch], n=nfft)
        H = np.fft.rfft(ir[:, ch], n=nfft)
        conv = np.fft.irfft(S * H, n=nfft)[:len(sig)]
        out[:, ch] = conv
    return out


# ---------------------------------------------------------------------------
# Foley & Instrument Generators
# ---------------------------------------------------------------------------

def gen_cello_harmonic_bed(rng: np.random.Generator, dur_s: float) -> np.ndarray:
    """Sub cello-like D minor harmonic bed (0..3.2s)."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros((n, 2), dtype=np.float64)

    # D1, D2, A2, F3, A3, C4 (warm D minor9 color)
    voices = [
        (36.71, 0.34, 0.0, 0.12),
        (73.42, 0.30, -0.18, 0.18),
        (110.00, 0.18, 0.22, 0.22),
        (174.61, 0.13, -0.32, 0.25),
        (220.00, 0.10, 0.34, 0.28),
        (261.63, 0.06, -0.10, 0.32),
    ]
    for f0, amp, pan, vib_depth_hz in voices:
        vib = vib_depth_hz * np.sin(2.0 * math.pi * 4.3 * t + pan)
        phase = 2.0 * math.pi * np.cumsum((f0 + vib) / SR)
        # Bowed string harmonic spectrum with warm rolloff
        tone = (
            1.00 * np.sin(phase)
            + 0.45 * np.sin(2.0 * phase + 0.2)
            + 0.22 * np.sin(3.0 * phase + 0.5)
            + 0.10 * np.sin(4.0 * phase + 0.9)
            + 0.04 * np.sin(5.0 * phase)
        )
        # Subtle bow rosin breath
        rosin = fft_bandpass(rng.standard_normal(n), 380.0, 1300.0, order=2) * 0.025
        voice = (tone + rosin) * amp
        place(out, voice, 0.0, gain=1.0, pan=pan)

    # Slow cinematic swell peaking around 2.6s, tapering into 3.2s
    env = np.sin(np.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 0.75
    env *= (0.45 + 0.55 * np.clip(t / 1.8, 0.0, 1.0))
    out *= env[:, None]
    return smooth_edges(fft_eq(out, high_cut=2400.0, order=2), fade_in_s=0.18, fade_out_s=0.25)


def gen_mech_tick(rng: np.random.Generator, pitch_hz: float = 2800.0, dur_s: float = 0.032) -> np.ndarray:
    """Delicate damped metallic watch/switch tick."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    sig = (
        0.55 * np.sin(2.0 * math.pi * pitch_hz * t) * np.exp(-t / 0.0022)
        + 0.35 * np.sin(2.0 * math.pi * (pitch_hz * 1.63) * t) * np.exp(-t / 0.0014)
        + 0.25 * fft_bandpass(rng.standard_normal(n), 1800.0, 6200.0, order=2) * np.exp(-t / 0.0018)
    )
    return smooth_edges(sig, fade_in_s=0.0003, fade_out_s=0.004)


def gen_airy_sweep(rng: np.random.Generator, dur_s: float, f_start: float, f_end: float, pan_start: float, pan_end: float) -> np.ndarray:
    """Airy treble light sweep without piercing harshness."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Two overlapping filtered bands crossfaded to create a smooth spectral glide
    b_lo = fft_bandpass(noise, min(f_start, f_end) * 0.7, min(f_start, f_end) * 1.6, order=2)
    b_hi = fft_bandpass(noise, max(f_start, f_end) * 0.7, max(f_start, f_end) * 1.35, order=2)
    u = np.clip(t / dur_s, 0.0, 1.0)
    if f_end >= f_start:
        mono = b_lo * (1.0 - u) + b_hi * u
    else:
        mono = b_hi * (1.0 - u) + b_lo * u
    # Add subtle harmonic shimmer
    f_inst = f_start + (f_end - f_start) * u
    shimmer = 0.08 * np.sin(2.0 * math.pi * np.cumsum(f_inst / SR))
    mono = (mono * 0.45 + shimmer) * (np.sin(math.pi * u) ** 1.3)
    pan = pan_start + (pan_end - pan_start) * u
    theta = (pan + 1.0) * 0.25 * math.pi
    out = np.column_stack([mono * np.cos(theta), mono * np.sin(theta)])
    return smooth_edges(fft_eq(out, high_cut=7800.0, order=2), fade_in_s=0.04, fade_out_s=0.08)


def gen_plastic_knock(rng: np.random.Generator, size_scale: float = 1.0) -> np.ndarray:
    """Light tactile PBT/polycarbonate keycap knock & shell release."""
    n = int(0.055 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f1 = 310.0 * size_scale
    f2 = 760.0 * size_scale
    f3 = 2150.0 * size_scale
    body = (
        0.55 * np.sin(2.0 * math.pi * f1 * t) * np.exp(-t / 0.011)
        + 0.35 * np.sin(2.0 * math.pi * f2 * t) * np.exp(-t / 0.0055)
        + 0.25 * np.sin(2.0 * math.pi * f3 * t) * np.exp(-t / 0.0022)
    )
    click = fft_bandpass(rng.standard_normal(n), 1400.0, 5200.0, order=2) * np.exp(-t / 0.0025) * 0.65
    return smooth_edges(body + click, fade_in_s=0.0002, fade_out_s=0.006)


def gen_low_thump(rng: np.random.Generator, f_start: float = 78.0, f_end: float = 34.0, dur_s: float = 0.28) -> np.ndarray:
    """Muted physical low chassis thump."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_inst = f_end + (f_start - f_end) * np.exp(-t / 0.032)
    phase = 2.0 * math.pi * np.cumsum(f_inst / SR)
    sub = np.sin(phase) * exp_env(n, 0.002, 0.085)
    thud = fft_bandpass(rng.standard_normal(n), 60.0, 260.0, order=2) * np.exp(-t / 0.025) * 0.5
    return smooth_edges(sub + thud, fade_in_s=0.001, fade_out_s=0.03)


def gen_spring_compression(rng: np.random.Generator, dur_s: float = 1.55) -> np.ndarray:
    """Shiny golden spring compression & stem descent (5.6..7.15s)."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    # Subtle metallic coil glide rising in pitch as spring compresses
    f_coil = 520.0 + 680.0 * (u ** 1.7)
    coil = (
        0.30 * np.sin(2.0 * math.pi * np.cumsum(f_coil / SR))
        + 0.16 * np.sin(2.0 * math.pi * np.cumsum((f_coil * 1.49) / SR))
        + 0.10 * np.sin(2.0 * math.pi * np.cumsum((f_coil * 2.31) / SR))
    )
    friction = fft_bandpass(rng.standard_normal(n), 1800.0, 5200.0, order=2) * 0.22
    env = (0.15 + 0.85 * (u ** 1.4)) * np.exp(-np.maximum(0.0, t - (dur_s - 0.08)) / 0.025)
    mono = (coil * 0.55 + friction) * env
    # Subtle stereo micro-delay for shiny metallic width
    d = int(0.009 * SR)
    out = np.zeros((n, 2), dtype=np.float64)
    out[:, 0] = mono * 0.75
    out[d:, 1] = mono[:-d] * 0.75
    return smooth_edges(fft_eq(out, high_cut=6800.0, order=2), fade_in_s=0.03, fade_out_s=0.02)


def gen_gasp(rng: np.random.Generator, dur_s: float = 0.62) -> np.ndarray:
    """Short rising breathy intake gasp before the 7.25s silence."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    noise = rng.standard_normal(n)
    b1 = fft_bandpass(noise, 550.0, 1400.0, order=2)
    b2 = fft_bandpass(noise, 1400.0, 3600.0, order=2)
    sig = (b1 * (1.0 - 0.5 * u) + b2 * (0.3 + 0.9 * u))
    env = (u ** 1.8) * np.exp(-np.maximum(0.0, u - 0.90) * 18.0)
    return smooth_edges(sig * env, fade_in_s=0.04, fade_out_s=0.015)


def gen_hero_switch_click(rng: np.random.Generator) -> np.ndarray:
    """Crisp, juicy, realistic mechanical switch click at 7.250s."""
    n = int(0.095 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    # Pre-actuation tactile bump at t=0, main snap at t=0.002s, bottom-out thock at t=0.005s
    snap = (
        0.90 * np.sin(2.0 * math.pi * 2450.0 * t) * np.exp(-t / 0.0018)
        + 0.65 * np.sin(2.0 * math.pi * 4350.0 * t) * np.exp(-t / 0.0011)
        + 0.55 * fft_bandpass(rng.standard_normal(n), 2000.0, 7800.0, order=2) * np.exp(-t / 0.0022)
    )
    t_bot = np.maximum(0.0, t - 0.0035)
    thock = (
        0.85 * np.sin(2.0 * math.pi * 215.0 * t_bot) * np.exp(-t_bot / 0.012)
        + 0.45 * np.sin(2.0 * math.pi * 440.0 * t_bot) * np.exp(-t_bot / 0.007)
    ) * (t >= 0.0035)
    mono = snap * 0.85 + thock * 0.75
    return smooth_edges(mono, fade_in_s=0.0001, fade_out_s=0.008)


def gen_sub_impact(rng: np.random.Generator, dur_s: float = 0.85) -> np.ndarray:
    """Cinematic sub impact at 7.250s."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_inst = 36.71 + (92.0 - 36.71) * np.exp(-t / 0.045)
    phase = 2.0 * math.pi * np.cumsum(f_inst / SR)
    sub = np.sin(phase) * exp_env(n, 0.0015, 0.28)
    punch = np.sin(2.0 * math.pi * 110.0 * t) * np.exp(-t / 0.025) * 0.35
    air = fft_bandpass(rng.standard_normal(n), 90.0, 480.0, order=2) * np.exp(-t / 0.04) * 0.25
    return smooth_edges(sub + punch + air, fade_in_s=0.0005, fade_out_s=0.05)


def gen_spring_vibration(dur_s: float = 0.42) -> np.ndarray:
    """Secondary metallic spring ping/vibration at 7.290s."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    sig = (
        0.50 * np.sin(2.0 * math.pi * 1680.0 * t) * np.exp(-t / 0.14)
        + 0.35 * np.sin(2.0 * math.pi * 2940.0 * t + 0.4) * np.exp(-t / 0.10)
        + 0.18 * np.sin(2.0 * math.pi * 4120.0 * t + 1.1) * np.exp(-t / 0.065)
    )
    return smooth_edges(sig, fade_in_s=0.002, fade_out_s=0.04)


def gen_arc_crackle(rng: np.random.Generator, dur_s: float = 0.045) -> np.ndarray:
    """Very short electrostatic arc crackle."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    impulses = np.zeros(n, dtype=np.float64)
    k = rng.integers(3, 7)
    pos = rng.integers(0, max(1, n // 2), size=k)
    impulses[pos] = rng.choice([-1.0, 1.0], size=k) * rng.uniform(0.4, 1.0, size=k)
    crackle = fft_bandpass(impulses, 2600.0, 9500.0, order=2)
    crackle += fft_bandpass(rng.standard_normal(n), 3200.0, 8800.0, order=2) * np.exp(-t / 0.004) * 0.25
    return smooth_edges(crackle, fade_in_s=0.0002, fade_out_s=0.008)


def gen_power_surge_drop(rng: np.random.Generator, dur_s: float = 1.20) -> np.ndarray:
    """7.25..8.45s power surge then drop into charged bed."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    # Surge peaks around 0.38s (7.63s), then drops/sags down to 0.95s (8.20s), then primes at 1.20s
    f_hum = np.where(
        t < 0.40,
        55.0 + 38.0 * (t / 0.40),
        93.0 - 48.0 * np.clip((t - 0.40) / 0.55, 0.0, 1.0),
    )
    phase = 2.0 * math.pi * np.cumsum(f_hum / SR)
    hum = 0.55 * np.sin(phase) + 0.30 * np.sin(2.0 * phase) + 0.16 * np.sin(3.0 * phase)
    surge_env = np.exp(-((t - 0.32) / 0.24) ** 2) * 0.95 + 0.22 * np.exp(-t / 0.9)
    prime_env = 0.35 * np.exp(-((t - 1.15) / 0.10) ** 2)
    air = fft_bandpass(rng.standard_normal(n), 320.0, 2400.0, order=2) * (surge_env * 0.32)
    mono = hum * (surge_env + prime_env) + air
    out = np.column_stack([mono, np.roll(mono, int(0.006 * SR))])
    return smooth_edges(fft_eq(out, high_cut=4800.0, order=2), fade_in_s=0.015, fade_out_s=0.04)


def gen_doppler_whoosh(rng: np.random.Generator, dur_s: float = 0.38, pan_start: float = -0.9, pan_end: float = 0.9) -> np.ndarray:
    """Fast copper-circuit Doppler whoosh."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    # Pitch/formant drops as it passes center
    f_center = 1600.0 * (1.0 - 0.58 * u) + 280.0
    phase = 2.0 * math.pi * np.cumsum(f_center / SR)
    tone = 0.25 * np.sin(phase) + 0.12 * np.sin(2.0 * phase)
    noise = rng.standard_normal(n)
    b_hi = fft_bandpass(noise, 1100.0, 4200.0, order=2)
    b_lo = fft_bandpass(noise, 260.0, 1100.0, order=2)
    whoosh = (b_hi * (1.0 - u) + b_lo * u) * 0.65 + tone
    env = np.sin(math.pi * u) ** 1.6
    mono = whoosh * env
    pan = pan_start + (pan_end - pan_start) * u
    theta = (pan + 1.0) * 0.25 * math.pi
    return smooth_edges(np.column_stack([mono * np.cos(theta), mono * np.sin(theta)]), fade_in_s=0.02, fade_out_s=0.03)


def gen_analog_pluck(freq: float, dur_s: float = 0.24, bright: float = 0.5) -> np.ndarray:
    """Warm analog sequencer pluck with gentle filter decay."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    # Additive saw-like stack with time-varying harmonic rolloff
    sig = np.zeros(n, dtype=np.float64)
    max_h = 10
    for k in range(1, max_h + 1):
        if freq * k > 9500.0:
            break
        h_decay = 0.045 + 0.14 / (k ** 0.7) * (0.4 + 0.8 * bright)
        sig += (1.0 / k) * np.sin(2.0 * math.pi * freq * k * t) * np.exp(-t / h_decay)
    env = exp_env(n, 0.002, 0.11)
    return smooth_edges(sig * env * 0.65, fade_in_s=0.001, fade_out_s=0.015)


def gen_copper_highway(rng: np.random.Generator, dur_s: float = 4.30) -> np.ndarray:
    """8.45..12.75s: synchronized analog motor swell, sequencer & driving bass."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    out = np.zeros((n, 2), dtype=np.float64)

    # Pulse grid: 40 steps of 0.1075s = 4.300s (139.53 BPM 16ths)
    step_s = dur_s / 40.0

    # 1. Analog motor swell (D1/D2 warm detuned saw/tri bed pulsing with 8th-notes)
    f_bass = 36.71
    detune = 0.22
    ph1 = 2.0 * math.pi * np.cumsum(np.full(n, f_bass) / SR)
    ph2 = 2.0 * math.pi * np.cumsum(np.full(n, f_bass * 2.0 + detune) / SR)
    ph3 = 2.0 * math.pi * np.cumsum(np.full(n, f_bass * 2.0 - detune) / SR)
    motor = (
        0.55 * np.sin(ph1)
        + 0.30 * np.sin(ph2) + 0.30 * np.sin(ph3)
        + 0.18 * np.sin(2.0 * ph2) + 0.12 * np.sin(3.0 * ph3)
    )
    pulse_mod = 0.55 + 0.45 * (0.5 + 0.5 * np.cos(2.0 * math.pi * t / (2.0 * step_s) - math.pi))
    motor_env = (0.35 + 0.65 * (u ** 0.85)) * pulse_mod
    # Add copper electrical hum shimmer
    hum_air = fft_bandpass(rng.standard_normal(n), 450.0, 2200.0, order=2) * 0.10 * motor_env
    place(out, motor * motor_env * 0.45 + hum_air, 0.0, gain=1.0, pan=0.0)

    # 2. Driving bass tension hits on 8th notes (20 hits)
    bass_notes = [73.42, 73.42, 73.42, 87.31, 73.42, 73.42, 82.41, 110.0]  # D2, F2, E2, A2
    for i in range(20):
        ti = i * 2.0 * step_s
        f_note = bass_notes[i % len(bass_notes)]
        bn = int(0.19 * SR)
        bt = np.arange(bn, dtype=np.float64) / SR
        bsig = (0.75 * np.sin(2.0 * math.pi * f_note * bt) + 0.35 * np.sin(4.0 * math.pi * f_note * bt))
        bsig *= exp_env(bn, 0.002, 0.075)
        gain_b = 0.28 + 0.22 * (i / 19.0)
        place(out, smooth_edges(bsig, 0.001, 0.015), ti, gain=gain_b, pan=0.0)

    # 3. Short melodic sequencer building (starts subtly at step 4, opens brighter)
    # D minor motif: D4, F4, A4, C5, D5, A4, F4, E4
    seq_freqs = [293.66, 349.23, 440.00, 523.25, 587.33, 440.00, 349.23, 329.63]
    for i in range(4, 40):
        ti = i * step_s
        prog = (i - 4) / 35.0
        f_seq = seq_freqs[(i - 4) % len(seq_freqs)]
        pluck = gen_analog_pluck(f_seq, dur_s=0.22, bright=0.15 + 0.85 * prog)
        pan = 0.45 * math.sin(i * 0.9)
        g = 0.10 + 0.22 * prog
        place(out, pluck, ti, gain=g, pan=pan)
        # Stereo ping-pong micro-delay
        place(out, pluck, ti + step_s * 0.75, gain=g * 0.38, pan=-pan * 0.85)

    # 4. Doppler whooshes flowing past
    whoosh_cues = [
        (0.50, -0.95, 0.95, 0.36, 0.28),
        (1.32, 0.95, -0.95, 0.34, 0.32),
        (2.15, -0.90, 0.90, 0.32, 0.36),
        (3.02, 0.95, -0.95, 0.30, 0.42),
        (3.76, -0.95, 0.95, 0.28, 0.48),
    ]
    for tw, p0, p1, dw, gw in whoosh_cues:
        w = gen_doppler_whoosh(rng, dur_s=dw, pan_start=p0, pan_end=p1)
        place(out, w, tw, gain=gw)

    return smooth_edges(fft_eq(out, high_cut=9200.0, order=2), fade_in_s=0.02, fade_out_s=0.03)


def gen_warm_glass_chord(dur_s: float = 1.25) -> np.ndarray:
    """Warm D glass chord (Dm9: D3, A3, D4, E4, F4, A4, D5) resolving at 12.75s."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros((n, 2), dtype=np.float64)
    # Warm frequencies with glassy 2nd/3rd/4.02x bell-like partials
    notes = [
        (146.83, 0.32, 0.00),
        (220.00, 0.28, -0.25),
        (293.66, 0.26, 0.25),
        (329.63, 0.20, -0.45),
        (349.23, 0.22, 0.45),
        (440.00, 0.18, -0.60),
        (587.33, 0.14, 0.60),
    ]
    for freq, amp, pan in notes:
        sig = (
            1.00 * np.sin(2.0 * math.pi * freq * t) * np.exp(-t / 0.72)
            + 0.32 * np.sin(2.0 * math.pi * (freq * 2.0) * t) * np.exp(-t / 0.48)
            + 0.14 * np.sin(2.0 * math.pi * (freq * 3.0) * t) * np.exp(-t / 0.26)
            + 0.06 * np.sin(2.0 * math.pi * (freq * 4.01) * t) * np.exp(-t / 0.14)
        )
        sig *= (1.0 - np.exp(-t / 0.008)) * amp
        place(out, sig, 0.0, gain=1.0, pan=pan)
    return smooth_edges(fft_eq(out, high_cut=7500.0, order=2), fade_in_s=0.002, fade_out_s=0.14)


def gen_low_drum_hit(rng: np.random.Generator, dur_s: float = 1.15) -> np.ndarray:
    """Deep cinematic low drum hit at 12.75s."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_inst = 36.71 + (108.0 - 36.71) * np.exp(-t / 0.038)
    phase = 2.0 * math.pi * np.cumsum(f_inst / SR)
    drum = np.sin(phase) * exp_env(n, 0.002, 0.34)
    skin = fft_bandpass(rng.standard_normal(n), 85.0, 420.0, order=2) * np.exp(-t / 0.035) * 0.42
    return smooth_edges(drum + skin, fade_in_s=0.001, fade_out_s=0.12)


# ---------------------------------------------------------------------------
# Main Composition Assembly
# ---------------------------------------------------------------------------

def build_mix() -> np.ndarray:
    rng = np.random.default_rng(42)
    dry = np.zeros((N, 2), dtype=np.float64)
    wet_send = np.zeros((N, 2), dtype=np.float64)

    # ------------------------------------------------------------------
    # 0.00 .. 3.20s: Moody rich D minor cello bed, ticks, airy sweeps
    # ------------------------------------------------------------------
    cello = gen_cello_harmonic_bed(rng, 3.25)
    place(dry, cello, 0.0, gain=0.58)
    place(wet_send, cello, 0.0, gain=0.35)

    tick_cues = [
        (0.38, 2900.0, -0.45, 0.14),
        (0.84, 3250.0, 0.38, 0.16),
        (1.26, 2750.0, -0.28, 0.15),
        (1.74, 3400.0, 0.52, 0.18),
        (2.18, 3050.0, -0.58, 0.17),
        (2.62, 3550.0, 0.30, 0.20),
        (2.96, 3800.0, -0.15, 0.21),
    ]
    for tt, fp, pan, g in tick_cues:
        tk = gen_mech_tick(rng, pitch_hz=fp)
        place(dry, tk, tt, gain=g, pan=pan)
        place(wet_send, tk, tt, gain=g * 0.55, pan=pan)
        # Stereo micro-delay echo
        place(dry, tk, tt + 0.014, gain=g * 0.32, pan=-pan)

    sweep1 = gen_airy_sweep(rng, 1.35, 1400.0, 4600.0, -0.75, 0.75)
    sweep2 = gen_airy_sweep(rng, 1.15, 3800.0, 1600.0, 0.80, -0.65)
    place(dry, sweep1, 0.75, gain=0.28)
    place(wet_send, sweep1, 0.75, gain=0.25)
    place(dry, sweep2, 2.00, gain=0.30)
    place(wet_send, sweep2, 2.00, gain=0.28)

    # ------------------------------------------------------------------
    # 3.20 .. 5.60s: Keys peel away, accelerating precision mechanism,
    #                muted low thump at 4.80s
    # ------------------------------------------------------------------
    # Cascading tactile plastic knocks & shell releases
    cascade_times = [
        3.22, 3.44, 3.64, 3.81, 3.96, 4.10, 4.22, 4.34,
        4.45, 4.55, 4.65, 4.74, 4.88, 5.00, 5.14, 5.30, 5.45,
    ]
    for idx, tk_t in enumerate(cascade_times):
        scale = 0.88 + 0.32 * ((idx * 37 % 10) / 10.0)
        knock = gen_plastic_knock(rng, size_scale=scale)
        pan = math.sin(idx * 1.15) * 0.82
        g = 0.24 + 0.14 * (idx / len(cascade_times))
        place(dry, knock, tk_t, gain=g, pan=pan)
        place(wet_send, knock, tk_t, gain=g * 0.35, pan=pan)
        # Subtle shell-release micro-echo
        place(dry, knock, tk_t + 0.011, gain=g * 0.22, pan=-pan * 0.7)

    # Wide stereo accelerating precision mechanism (3.30..5.55s)
    t_mech = 3.30
    step_m = 0.15
    step_idx = 0
    while t_mech < 5.55:
        mtk = gen_mech_tick(rng, pitch_hz=2600.0 + 90.0 * (step_idx % 6), dur_s=0.022)
        pan_m = -0.85 if (step_idx % 2 == 0) else 0.85
        g_m = 0.11 + 0.12 * ((t_mech - 3.30) / 2.25)
        place(dry, mtk, t_mech, gain=g_m, pan=pan_m)
        t_mech += step_m
        step_m = max(0.042, step_m * 0.925)
        step_idx += 1

    # Muted low thump at 4.80s
    thump_48 = gen_low_thump(rng, f_start=74.0, f_end=34.0, dur_s=0.30)
    place(dry, thump_48, 4.80, gain=0.68, pan=0.0)
    place(wet_send, thump_48, 4.80, gain=0.22, pan=0.0)

    # ------------------------------------------------------------------
    # 5.60 .. 7.25s: Stem descends, golden spring compresses, ratchet,
    #                bass acceleration, rising gasp, brief silence before 7.25
    # ------------------------------------------------------------------
    spring_comp = gen_spring_compression(rng, dur_s=1.56)
    place(dry, spring_comp, 5.60, gain=0.45)
    place(wet_send, spring_comp, 5.60, gain=0.25)

    # Tension ratchet + bass acceleration (5.65..7.16s)
    t_rat = 5.65
    dt_rat = 0.145
    r_idx = 0
    while t_rat < 7.15:
        rat = gen_mech_tick(rng, pitch_hz=3100.0 + 80.0 * r_idx, dur_s=0.020)
        pan_r = 0.40 * math.sin(r_idx * 1.3)
        prog_r = (t_rat - 5.65) / 1.50
        place(dry, rat, t_rat, gain=0.14 + 0.16 * prog_r, pan=pan_r)

        # Accelerating sub bass pulse
        bp = gen_low_thump(rng, f_start=65.0 + 15.0 * prog_r, f_end=36.71, dur_s=0.11)
        place(dry, bp, t_rat, gain=0.20 + 0.25 * prog_r, pan=0.0)

        t_rat += dt_rat
        dt_rat = max(0.052, dt_rat * 0.905)
        r_idx += 1

    # Short rising gasp (6.54..7.16s), leaving 7.17..7.25s pocket of silence
    gasp = gen_gasp(rng, dur_s=0.62)
    place(dry, gasp, 6.54, gain=0.42, pan=0.0)
    place(wet_send, gasp, 6.54, gain=0.22, pan=0.0)

    # Duck everything in the dramatic pre-impact silence window (7.185..7.248s)
    s_sil0 = int(7.185 * SR)
    s_sil1 = int(7.248 * SR)
    sil_fade = np.linspace(1.0, 0.02, int(0.015 * SR))
    dry[s_sil0 - len(sil_fade):s_sil0] *= sil_fade[:, None]
    dry[s_sil0:s_sil1] *= 0.02
    wet_send[s_sil0:s_sil1] *= 0.08

    # ------------------------------------------------------------------
    # EXACTLY 7.250s: Crisp juicy mechanical switch click + sub impact
    # 7.290s: Secondary spring vibration
    # 7.255..7.55s: Short electric arc crackles spreading
    # 7.25..8.45s: Power surges and drops
    # ------------------------------------------------------------------
    hero_click = gen_hero_switch_click(rng)
    place(dry, hero_click, 7.250, gain=0.95, pan=0.0)
    place(wet_send, hero_click, 7.250, gain=0.35, pan=0.0)

    sub_hit = gen_sub_impact(rng, dur_s=0.85)
    place(dry, sub_hit, 7.250, gain=0.88, pan=0.0)
    place(wet_send, sub_hit, 7.250, gain=0.18, pan=0.0)

    spring_vib = gen_spring_vibration(dur_s=0.42)
    place(dry, spring_vib, 7.290, gain=0.30, pan=0.12)
    place(wet_send, spring_vib, 7.290, gain=0.25, pan=-0.12)

    arc_cues = [
        (7.258, -0.22, 0.30),
        (7.285, 0.35, 0.28),
        (7.325, -0.58, 0.24),
        (7.375, 0.72, 0.20),
        (7.435, -0.85, 0.16),
        (7.500, 0.90, 0.12),
    ]
    for ta, pa, ga in arc_cues:
        arc = gen_arc_crackle(rng, dur_s=0.042)
        place(dry, arc, ta, gain=ga, pan=pa)
        place(wet_send, arc, ta, gain=ga * 0.45, pan=pa)

    power_sd = gen_power_surge_drop(rng, dur_s=1.20)
    place(dry, power_sd, 7.255, gain=0.58)
    place(wet_send, power_sd, 7.255, gain=0.26)

    # ------------------------------------------------------------------
    # 8.45 .. 12.75s: Copper circuit highway, motor swell, doppler whooshes,
    #                 melodic sequencer, bass tension
    # ------------------------------------------------------------------
    highway = gen_copper_highway(rng, dur_s=4.30)
    place(dry, highway, 8.450, gain=0.82)
    place(wet_send, highway, 8.450, gain=0.28)

    # ------------------------------------------------------------------
    # 12.75 .. 14.00s: Warm D glass chord + low drum hit, tail decays to 0
    # ------------------------------------------------------------------
    glass_chord = gen_warm_glass_chord(dur_s=1.25)
    place(dry, glass_chord, 12.750, gain=0.78)
    place(wet_send, glass_chord, 12.750, gain=0.48)

    low_drum = gen_low_drum_hit(rng, dur_s=1.18)
    place(dry, low_drum, 12.750, gain=0.88, pan=0.0)
    place(wet_send, low_drum, 12.750, gain=0.30, pan=0.0)

    # ------------------------------------------------------------------
    # Reverb & Master Bus Processing
    # ------------------------------------------------------------------
    ir = make_reverb_ir(rng, dur_s=1.65)
    wet = fft_convolve_stereo(wet_send, ir)
    mix = dry + wet * 0.62

    # Gentle DC removal + subsonic cleanup (<24 Hz) + smooth air ceiling (<15.5 kHz)
    mix = fft_eq(mix, low_cut=24.0, high_cut=15500.0, order=2)

    # Warm analog-style soft-knee compression / saturation for laptop audibility
    drive = 1.35
    mix = np.tanh(mix * drive) / math.tanh(drive)

    # Gentle RMS-aware glue compression (envelope follower)
    mono_env = np.sqrt(0.5 * (mix[:, 0] ** 2 + mix[:, 1] ** 2))
    win = int(0.035 * SR)
    kernel = np.ones(win, dtype=np.float64) / win
    rms = np.convolve(mono_env, kernel, mode="same")
    thresh = 0.24
    ratio = 2.2
    comp_gain = np.where(rms > thresh, (thresh + (rms - thresh) / ratio) / np.maximum(rms, 1e-9), 1.0)
    mix *= comp_gain[:, None]

    # Enforce exact zero endpoints (20ms fade-in, 160ms tail decay to exact 0.0)
    mix = smooth_edges(mix, fade_in_s=0.020, fade_out_s=0.160)
    mix[0] = 0.0
    mix[-1] = 0.0

    # Normalize to -1.0 dBFS peak
    peak = float(np.max(np.abs(mix)))
    if peak > 1e-12:
        mix *= db_to_lin(-1.0) / peak

    return mix


def write_wav(path: str, audio: np.ndarray) -> None:
    pcm = np.clip(np.round(audio * 32767.0), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


if __name__ == "__main__":
    stereo_mix = build_mix()
    write_wav("mix.wav", stereo_mix)

