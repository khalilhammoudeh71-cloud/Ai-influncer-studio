// Read the transparent brush layer before compositing any background. An
// opaque black background would make every pixel look like a brush stroke.
export function encodeMaskPixels(pixels: Uint8ClampedArray, transparentEdits: boolean) {
  let painted = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const marked = pixels[i + 3] > 0;
    if (marked) painted++;
    const value = marked && !transparentEdits ? 255 : 0;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    pixels[i + 3] = marked && transparentEdits ? 0 : 255;
  }
  if (!painted) throw new Error('Paint the area to edit first.');
}

export function exportInpaintMask(overlay: HTMLCanvasElement | null, model: string) {
  if (!overlay?.width || !overlay.height) throw new Error('Wait for the image to load before painting.');
  const brush = overlay.getContext('2d');
  const output = document.createElement('canvas');
  output.width = overlay.width;
  output.height = overlay.height;
  const context = output.getContext('2d');
  if (!brush || !context) throw new Error('Cannot read the painted area.');
  const image = brush.getImageData(0, 0, output.width, output.height);
  encodeMaskPixels(image.data, model.startsWith('openai:') || model === 'replit:gpt-image-1');
  context.putImageData(image, 0, 0);
  const mask = output.toDataURL('image/png');
  if (!mask.startsWith('data:image/png;base64,')) throw new Error('Could not export the painted area.');
  return mask;
}
