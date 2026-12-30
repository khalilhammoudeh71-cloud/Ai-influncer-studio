// MP4 encoders may revisit a header after writing gigabytes of packets.
// Keep the data as immutable blob parts and splice only the patched bytes.
// A BufferTarget would also require a contiguous copy of the whole video.
export class MediaBlob {
  private parts:Blob[] = [];
  private length = 0;

  write({position,data}:{position:number; data:Uint8Array<ArrayBuffer>}) {
    const next = new Blob([data]);
    if (position === this.length) {
      this.parts.push(next);
    } else if (position > this.length) {
      // Reserve an unwritten header without allocating a video-sized buffer.
      const padding = new Blob([new Uint8Array(Math.min(1024*1024,position-this.length))]);
      for (let gap = position-this.length; gap > 0; gap -= padding.size) {
        this.parts.push(gap >= padding.size ? padding : padding.slice(0,gap));
      }
      this.parts.push(next);
    } else {
      const current = new Blob(this.parts);
      this.parts = [current.slice(0,position),next,current.slice(position+next.size)];
    }
    this.length = Math.max(this.length,position+next.size);
  }

  finish(type:string) {
    return new Blob(this.parts,{type});
  }
}
