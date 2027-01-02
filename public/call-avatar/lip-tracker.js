// MediaPipe's WASM loader needs a classic worker with importScripts.
(async () => {
  const { FaceLandmarker, FilesetResolver } = await import('/skin/runtime/vision_bundle.mjs');
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  const expression = self.location.search === '?expression=1';
  // Estimate an aperture for this frame alone. Temporal landmark smoothing
  // shifts short consonants away from their original presentation time.
  const phrase = self.location.search === '?phrase=1';
  const model = await FaceLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/face_landmarker.task', delegate: 'CPU' },
    runningMode: phrase ? 'IMAGE' : 'VIDEO',
    outputFaceBlendshapes: expression,
    numFaces: 1,
  });
  self.onmessage = ({ data: { image, time } }) => {
    let aperture, smile;
    try {
      const result = phrase ? model.detect(image) : model.detectForVideo(image, time);
      const points = result.faceLandmarks[0];
      if (expression && points) {
        const shapes = result.faceBlendshapes?.[0]?.categories;
        const score = name => shapes?.find(shape => shape.categoryName === name)?.score ?? 0;
        smile = Math.min(score('mouthSmileLeft'), score('mouthSmileRight'));
      }
      if (points) {
        const distance = (a, b) => Math.hypot(
          (points[a].x - points[b].x) * image.width,
          (points[a].y - points[b].y) * image.height,
        );
        aperture = distance(13, 14) / distance(61, 291);
      }
    } finally {
      image.close();
      self.postMessage({time, aperture, smile});
    }
  };
  self.postMessage({ready:true});
})().catch(() => self.postMessage({ready:false}));
