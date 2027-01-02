"""Local research only. Measure a single-speaker avatar recording on its original timeline."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

import imageio_ffmpeg
import numpy as np
import python_speech_features
import torch

from offset import estimate

directory = Path(os.environ['SYNCNET_DIR'])
sys.path.insert(0, str(directory / 'syncnet'))
from SyncNetModel import S


def decode(path, options):
    # Preserve relative track starts, padding late audio/video instead of
    # starting the two decoders independently at the first nonempty packet.
    return subprocess.check_output([
        imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-nostdin', '-protocol_whitelist', 'file',
        '-copyts', '-start_at_zero', '-i', str(path.resolve(strict=True)), '-t', '60', *options, '-'
    ])


def features(model, path, crop):
    vf = 'fps=25:start_time=0,' + (f'crop={crop},' if crop else '') + 'scale=224:224'
    frames = decode(path, ['-an', '-vf', vf, '-pix_fmt', 'bgr24', '-f', 'rawvideo'])
    face = np.frombuffer(frames, np.uint8).reshape(-1, 224, 224, 3)
    samples = decode(path, ['-vn', '-ac', '1', '-af', 'aresample=16000:async=1:first_pts=0', '-f', 's16le'])
    pcm = np.frombuffer(samples, '<i2')
    coeffs = python_speech_features.mfcc(pcm, 16000).astype(np.float32)
    n = min(len(face) - 4, (len(coeffs) - 20)//4 + 1)
    if n < 60:
        raise ValueError('Need at least 2.6 seconds of paired speech and video')
    vision, audio = [], []
    for i in range(0, n, 16):
        group = range(i, min(n, i+16))
        pixels = np.stack([face[j:j+5] for j in group])
        spectral = np.stack([coeffs[4*j:4*j+20].T for j in group])
        vision.append(model.forward_lip(torch.from_numpy(pixels).permute(0,4,1,2,3).float()).numpy())
        audio.append(model.forward_aud(torch.from_numpy(spectral)[:, None]).numpy())
    return np.concatenate(vision), np.concatenate(audio)


@torch.inference_mode()
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', type=Path, nargs='+')
    parser.add_argument('--crop', help='Fixed face square as width:height:x:y. Include the chin.')
    parser.add_argument('--controls', action='store_true', help='Check response to known shifts of the same speech')
    args = parser.parse_args()
    if args.crop and (len(args.crop.split(':')) != 4 or not all(p.isdecimal() for p in args.crop.split(':'))):
        parser.error('Use four integers for the crop')
    torch.set_num_threads(4)
    model = S().eval()
    weights = directory/'syncnet_v2.model'
    if hashlib.sha256(weights.read_bytes()).hexdigest() != '961e8696f888fce4f3f3a6c3d5b3267cf5b343100b238e79b2659bff2c605442':
        raise ValueError('Unrecognized Oxford SyncNet checkpoint')
    model.load_state_dict(torch.load(weights, map_location='cpu', weights_only=True))
    for path in args.files:
        v, a = features(model, path, args.crop)
        result = {'file': path.name, 'overall': estimate(v, a), 'windows': []}
        if args.controls:
            result['delay_audio_160'] = estimate(v[4:], a[:-4])
            result['delay_picture_160'] = estimate(v[:-4], a[4:])
        # Disjoint 5-second blocks with a pair of margins for the offset search.
        for i in range(0, len(v)-59, 125):
            result['windows'].append({'from_s': i / 25, **estimate(v[i:i+125], a[i:i+125])})
        print(json.dumps(result), flush=True)


if __name__ == '__main__':
    main()
