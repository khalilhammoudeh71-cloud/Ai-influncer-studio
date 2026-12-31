// MediaPipe's WASM loader needs a classic worker with importScripts.
(async () => {
  const { FaceLandmarker, FilesetResolver } = await import('/skin/runtime/vision_bundle.mjs');
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  const model = await FaceLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
  });
  self.onmessage = ({ data: { image, time } }) => {
    let aperture;
    try {
      const points = model.detectForVideo(image, time).faceLandmarks[0];
      if (points) {
        const distance = (a, b) => Math.hypot(
          (points[a].x - points[b].x) * image.width,
          (points[a].y - points[b].y) * image.height,
        );
        aperture = distance(13, 14) / distance(61, 291);
      }
    } finally {
      image.close();
      self.postMessage({time, aperture});
    }
  };
  self.postMessage({ready:true});
})().catch(() => self.postMessage({ready:false}));
