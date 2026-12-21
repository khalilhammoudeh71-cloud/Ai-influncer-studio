// Pinned imageio-ffmpeg Linux wheel. Keep the executable compressed in the function.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {brotliCompressSync,constants} from 'node:zlib';
const url='https://files.pythonhosted.org/packages/5d/14/3b70aad546d18016d41ab45f41046ea0ab857a9b353fdf12f3f07a7a6f15/imageio_ffmpeg-0.8.2-py3-none-manylinux_2_28_x86_64.whl';
const hash='4749aa8d7c46c0c194373e97d0dba0b8cee66cd1c4fcea84a91ac37d46f79dc1';
if(!existsSync('video-runtime.br')){
 const wheel=process.env.VIDEO_WHEEL||'/tmp/studio-video.whl';
 if(!process.env.VIDEO_WHEEL)execFileSync('curl',['-fsSL','--retry','3',url,'-o',wheel]);
 if(createHash('sha256').update(readFileSync(wheel)).digest('hex')!==hash)throw Error('Invalid video runtime');
 const bin=execFileSync('unzip',['-p',wheel,'*/binaries/ffmpeg-*'],{maxBuffer:200*1024**2});
 writeFileSync('video-runtime.br',brotliCompressSync(bin,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}));
}
if(process.platform==='linux'){
 const {brotliDecompressSync}=await import('node:zlib');
 const {unlinkSync}=await import('node:fs');
 const test='/tmp/studio-build-ffmpeg';
 writeFileSync(test,brotliDecompressSync(readFileSync('video-runtime.br')),{mode:0o700});
 try{execFileSync(test,['-v','error','-f','lavfi','-i','color=s=64x64','-frames:v','1','-c:v','libx264','-f','null','-'])}
 finally{unlinkSync(test)}
}
