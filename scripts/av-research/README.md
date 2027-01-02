# Local lip-sync validation

Offline research on a single consenting avatar. No media, model weights or Python runtime are included in the app. See [Oxford's terms and citation](https://www.robots.ox.ac.uk/~vgg/software/lipsync/) and [SyncNet Python](https://github.com/joonson/syncnet_python). This tool uses the reference model class and a separate timestamp-preserving decoder and offset scorer. It never changes Studio settings.

In a temporary Python 3.12 environment with the dependencies below, point SYNCNET_DIR at a local research directory with the upstream repository in syncnet/ (tested at 907c0b579c2e2d83f0eae1b2ac9e720cde4e5623) and Oxford's original syncnet_v2.model file. Use only a trusted local checkout. The checkpoint digest is verified before loading. Run from this directory.

```sh
python -m pip install torch==2.9.1 numpy scipy python_speech_features==0.6 imageio-ffmpeg
python -m unittest test_offset.py
python measure.py --controls "$SYNCNET_DIR/example.avi"
python measure.py --crop 152:152:76:50 --controls /path/to/clip.mp4
```

Run the example before interpreting recordings. The Oxford example should read +120 ms. The two controls should read −40 ms and +280 ms. They shift one sequence of features by four frames to check sign and units. Use a square crop around one stable, frontal face, including the chin. Replace the example width, height, left and top in pixels for each new framing. Avoid a moving crop, overlays, cuts or multiple speakers. Decoding is limited to the first minute. Check the full clip and individual windows.

Positive values mean voice first, negative values picture first. Each step is 40 ms at 25 fps. The confidence is median distance minus minimum distance. Margin compares the best match with alternatives more than two frames away. Weak, ambiguous, short or out-of-range results return null. A single overall estimate can hide changing offsets. The values describe the file, including any encoder or capture skew. They cannot measure real headphone latency or establish provider fault.

Obtain an incoming sample using Quality in a call. Opt in to Record avatar only, select Record and check, then save before closing the panel. Exporting a generated preview also works. Compare the recording with the playback report from the same reply. The live measurement compares short energy bins at the input and output of the speaker graph, separately from facial motion. The output queue is a browser estimate and is already included when the browser supplies presentation timestamps. Do not add it twice.
