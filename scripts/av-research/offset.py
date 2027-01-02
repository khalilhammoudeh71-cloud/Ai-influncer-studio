"""Compare SyncNet embeddings on matching interiors, without padding the edges."""
import numpy as np


def estimate(video, sound, radius=15):
    n = min(len(video), len(sound))
    if n < 2 * radius + 30:
        return {'voice_lead_ms': None, 'reason': 'too short'}
    # Earlier audio matching a later face is a positive voice lead.
    distances = np.array([
        np.linalg.norm(video[radius:n-radius] - sound[radius-i:n-radius-i], axis=1).mean()
        for i in range(-radius, radius + 1)
    ])
    best = int(distances.argmin())
    confidence = np.median(distances) - distances[best]
    margin = distances[np.abs(np.arange(len(distances)) - best) > 2].min() - distances[best]
    # These are conservative project screening rules, not a calibrated probability.
    clear = 0 < best < 2 * radius and confidence >= 3 and margin >= 0.5
    return {'voice_lead_ms': (best-radius)*40 if clear else None,
            'confidence': round(float(confidence), 2), 'margin': round(float(margin), 2)}
