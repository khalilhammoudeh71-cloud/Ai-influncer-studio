// A completed output that failed local framing checks. Provider failures
// must never be treated as a reason to start another paid job here.
export class InvalidSwapFrame extends Error {}

type FaceRegion={x:number;y:number;width:number};

// Both boxes use fractions of the same square crop, independent of output resolution.
export function matchesSwapRegion(expected:FaceRegion,replacement:FaceRegion){
  const ratio=replacement.width/expected.width;
  const offset=Math.hypot(replacement.x-expected.x,replacement.y-expected.y);
  return ratio>.55 && ratio<1.65 && offset<.17;
}
