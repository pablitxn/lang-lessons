"""Regenerate the five local interface effect sets with Python's standard library."""

from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path
from random import Random
from struct import pack
from typing import NamedTuple
import wave


OUTPUT = Path(__file__).resolve().parents[1] / "public/sounds/custom"
RATE = 24_000


class Gesture(NamedTuple):
    milliseconds: int
    brightness: float
    motion: float


# Each action is a single gesture. Back reverses travel, selection is a short
# contact, and the longer confirmation and alert have distinct contours.
GESTURES = {
    "navigate": Gesture(122, 1.00, 0.75),
    "back": Gesture(111, 0.89, -0.78),
    "select": Gesture(68, 1.09, 0.18),
    "success": Gesture(193, 1.04, 1.22),
    "notification": Gesture(225, 1.34, -0.32),
}


def resonance(center, bandwidth):
    """Damped cavity response to an impulse or a stream of air."""
    radius = exp(-pi * bandwidth / RATE)
    feedback = 2 * radius * cos(tau * center / RATE)
    previous = older = 0.0

    def filter_sample(sample):
        nonlocal previous, older
        value = sample + feedback * previous - radius**2 * older
        older, previous = previous, value
        return value

    return filter_sample


def bubble(gesture, noise):
    # A small water pop with an airy rim and a rapidly changing cavity size.
    rim = resonance(2610, 1100)
    phase = 0.0
    for x, air in noise:
        bend = 1 - exp(-6 * x)
        frequency = (566 + 484 * gesture.motion * (bend - 0.44)) * gesture.brightness
        phase += tau * frequency / RATE
        wet = sin(phase) * (1 + 0.23 * cos(phase))
        yield (wet + 0.12 * rim(air) * exp(-12 * x)) * exp(-5.9 * x)


def paper(gesture, noise):
    # The page flexes as the fingertip slides, then the edge slips free.
    fold = resonance(727 * gesture.brightness, 424)
    fiber = resonance(2990 * gesture.brightness, 1625)
    grain = resonance(192, 132)
    for x, air in noise:
        pressure = sin(pi * x) ** 0.65 * (1 + gesture.motion * (x - 0.5))
        texture = 0.36 + min(1.6, abs(grain(air)) / 87)
        yield pressure * texture * (0.12 * fold(air) + 1.25 * fiber(air))


def pebble(gesture, noise):
    # A soft stone tap with short, inharmonic resonances and a trace of grit.
    damping = 1460 / gesture.milliseconds
    body = resonance(675 * gesture.brightness, damping)
    edge = resonance(1794 * gesture.brightness, 2.1 * damping)
    grit = resonance(3547, 1850)
    for x, air in noise:
        impact = exp(-x * gesture.milliseconds * 4) * (1 + 0.54 * air)
        knock = body(impact) + (1.8 + gesture.motion) * edge(impact)
        yield knock + 2.4 * grit(air) * exp(-23 * x)


def puff(gesture, noise):
    # Filtered air travels between two soft, broad resonances.
    hollow = resonance(364 * gesture.brightness, 172)
    breath = resonance(1039 * gesture.brightness, 447)
    for x, air in noise:
        travel = 0.5 + gesture.motion * (x - 0.5)
        cloud = (1 - travel) * hollow(air) + 4 * travel * breath(air)
        yield cloud * sin(pi * x) ** 1.35 * exp(-1.4 * x)


def spring(gesture, noise):
    # A rubber latch releases under tension. Its wobble settles as it recedes.
    latch = resonance(1750, 870)
    phase = 0.0
    for x, air in noise:
        wobble = exp(-5 * x) * cos(12 * x)
        frequency = (348 + (214 + 128 * gesture.motion) * wobble) * gesture.brightness
        phase += tau * frequency / RATE
        tension = sin(phase + 0.54 * sin(2.63 * phase) * exp(-7 * x))
        yield (tension + 0.11 * latch(air) * exp(-18 * x)) * exp(-5 * x)


def render(effect, action):
    gesture = GESTURES[action]
    count = RATE * gesture.milliseconds // 1000
    rng = Random(f"{effect.__name__}/{action}")
    noise = ((i / (count - 1), rng.uniform(-1, 1)) for i in range(count))
    samples = []
    low = 0.0
    cutoff = 1 - exp(-tau * 110 / RATE)
    for i, value in enumerate(effect(gesture, noise)):
        # Remove rumble and smooth both boundaries, even for short contacts.
        low += cutoff * (value - low)
        fade = min(1, i / (RATE * 0.0015), (count - 1 - i) / (RATE * 0.012))
        samples.append((value - low) * (0.5 - 0.5 * cos(pi * fade)))

    # Match the active part of each gesture while leaving 6 dB of headroom.
    peak = max(map(abs, samples))
    active = [s for s in samples if abs(s) > peak * 0.025]
    rms = sqrt(sum(s * s for s in active) / len(active))
    gain = min(10 ** (-21 / 20) / rms, 0.5 / peak)
    pcm = [round(s * gain * 32767) for s in samples]
    directory = OUTPUT / effect.__name__
    directory.mkdir(parents=True, exist_ok=True)
    with wave.open(str(directory / f"{action}.wav"), "wb") as output:
        output.setparams((1, 2, RATE, count, "NONE", "not compressed"))
        output.writeframes(pack(f"<{count}h", *pcm))


if __name__ == "__main__":
    for family in (bubble, paper, pebble, puff, spring):
        for event in GESTURES:
            render(family, event)
