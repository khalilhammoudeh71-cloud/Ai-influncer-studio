import unittest
import numpy as np
from offset import estimate


class Timing(unittest.TestCase):
    def test_lead_sign_and_step(self):
        frames = np.random.default_rng(1).normal(size=(230, 20))
        for lead in (-6, -2, 0, 4, 8):
            self.assertEqual(estimate(frames, np.roll(frames, -lead, axis=0))['voice_lead_ms'], lead * 40)

    def test_ambiguous_or_missing(self):
        a = np.ones((200, 20))
        self.assertIsNone(estimate(a, a)['voice_lead_ms'])
        self.assertIsNone(estimate(a[:20], a[:20])['voice_lead_ms'])
        repeated = np.tile(np.eye(4)*20, (50, 1))
        self.assertIsNone(estimate(repeated, repeated)['voice_lead_ms'])
