import { CloneModes, ChangeModes } from './VoiceModes';
import {restoreToolList, soundDestination, soundTools} from './soundTools';
import { Star } from 'lucide-react';
import React from 'react';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync} from 'node:fs';
import {shelves} from './toolCatalog';
import {editorMedia, type ToolMedia} from './editingTools';
import ToolDirectory from './ToolDirectory';

const cards = shelves.flatMap(s => s.cards);
const idle = () => {};
const render = (filter:string, media?: ToolMedia) => renderToStaticMarkup(
  <ToolDirectory media={media} entries={[]} open={idle} favorites={['crop','compare']} recent={['join','compare','look']} toggle={idle}
    change={idle} filter={filter}/>
);
test('image and video directories put editors first, keep shared tools and cover the entire catalog', () => {
  const images = render('All', 'image'), videos = render('All', 'video');
  assert.match(images, /Image apps.*?<h2[^>]*>Photo editing/s);
  assert.match(videos, /Video apps.*?<h2[^>]*>Video &amp; voice/s);
  const ids = (html: string) => [...html.matchAll(/data-tool="([^"]+)"/g)].map(match => match[1]);
  const photo = ids(images), video = ids(videos);
  assert.equal(video[0], 'video-edit');
  assert.deepEqual(new Set([...photo, ...video]), new Set(cards.map(([id]) => id)));
  for (const list of [photo, video]) {
    assert.equal(list.length, new Set(list).size);
    for (const id of ['continuity', 'product-studio', 'talk', 'frame']) assert.ok(list.includes(id), id);
  }
  for (const id of ['story', 'crop', 'inpaint', 'retake', 'skin-enhancer', 'upscaler']) {
    assert.ok(photo.includes(id) && !video.includes(id), id);
  }
  for (const id of ['join', 'lip-sync', 'extend-video', 'video-edit', 'video-skin', 'video-retake', 'conversation', 'call-reel', 'video-portraits', 'video-repair']) {
    assert.ok(video.includes(id) && !photo.includes(id), id);
    assert.equal(editorMedia({initialTool:id}), 'video');
  }
  assert.equal(editorMedia({initialTool:'inpaint'}), 'image');
  assert.equal(editorMedia({toolMedia:'video'}), 'video');
  assert.deepEqual(ids(render('Recent','image')), ['look']);
  assert.deepEqual(ids(render('Recent','video')), ['join']);
  assert.deepEqual(ids(render('Favorites','video')), []);
  assert.deepEqual(ids(render('Favorites','image')), ['crop']);
});
test('All shows every tool once without a search or category selection',()=>{
  const html=render('All');
  assert.equal(new Set(cards.map(c=>c[0])).size,cards.length);
  assert.equal(html.match(/<article/g)?.length,cards.length);
  assert.doesNotMatch(html,/<details|Show all examples|directory-footer/);
  assert.equal(html.match(/class="directory-open"/g)?.length,cards.length);
  assert.equal(html.match(/class="(?:directory-photo|tool-illustration)"/g)?.length,cards.length);
  for(const [id,title,summary,example,photo] of cards){
    assert.ok(title && summary && example && html.includes('data-tool="'+id+'"'));
    if(photo) assert.ok(existsSync('public'+photo),photo);
  }
});
test('Each category includes its subgroups, favorites and recent stay distinct',()=>{
  for(const name of new Set(shelves.map(s=>s.category))){
    const html=render(name);
    for(const s of shelves) for(const [id] of s.cards)
      assert.equal(html.includes('data-tool="'+id+'"'),name===s.category,id);
  }
  assert.equal(render('Favorites').match(/<article/g)?.length,1);
  assert.match(render('Recent'),/data-tool="join".*data-tool="look"/s);
});
test('paired tools display both photos, single examples do not imply a transformation',()=>{
  const html=renderToStaticMarkup(<ToolDirectory entries={[{id:'beautify',icon:Star,demoBefore:'/demo/beautify_before.png',demoAfter:'/demo/beautify_after.png'}]}
    open={idle} favorites={[]} recent={[]} toggle={idle} change={idle} filter="Photo editing"/>);
  assert.match(html,/data-tool="beautify".*beautify_before.png.*>Before<.*beautify_after.png.*>After</s);
  assert.equal(html.match(/>Before</g)?.length,3);
});
test('custom preview files exist and video tools have working media sources',()=>{
  const html=render('All');
  for(const [,path] of html.matchAll(/(?:src|poster)="(\/(?:toolkit|demo-assets)\/[^"]+)"/g))
    assert.ok(existsSync('public'+path),path);
  assert.equal(html.match(/<video/g)?.length,6);
  assert.match(html,/part0.mp4.*part1.mp4/s);
});

test('retired comparison tool stays hidden even in saved lists',()=>{
  for(const filter of ['All','Photo editing','Favorites','Recent'])
    assert.doesNotMatch(render(filter),/data-tool="compare"|Compare two photos/);
  assert.match(render('Photo editing'),/data-tool="crop"/);
});
test('image retake and inpaint remain separate from video retake',()=>{
  const photos=render('Photo editing'),videos=render('Video & voice');
  assert.match(photos,/data-tool="retake"/);
  assert.match(photos,/data-tool="inpaint"/);
  assert.doesNotMatch(photos,/data-tool="video-retake"/);
  assert.match(videos,/data-tool="video-retake"/);
  assert.match(videos,/data-tool="video-repair"/);
  assert.doesNotMatch(photos,/data-tool="video-repair"/);
});

test('sound shortcuts are scoped to audio, including favorites and recent tools', () => {
  assert.equal(editorMedia({toolMedia:'audio'}), 'audio');
  const audio = (filter:string) => renderToStaticMarkup(<ToolDirectory media="audio" entries={soundTools}
    open={idle} favorites={['voice-clone','join']} recent={['voice-isolate','crop']} toggle={idle} change={idle} filter={filter}/>);
  const tools = (filter:string) => [...audio(filter).matchAll(/data-tool="([^"]+)"/g)].map(m => m[1]);
  assert.match(audio('All'), /Sound apps/);
  assert.deepEqual(tools('All'), soundTools.map(tool => tool.id));
  assert.ok(tools('Audio').includes('voice-song'));
  assert.ok(tools('Audio').includes('voice-dub'));
  assert.equal(soundTools.find(tool => tool.id === 'voice-dub')?.destination,'dub');
  assert.equal(soundTools.find(tool => tool.id === 'voice-song')?.destination, 'song');
  assert.equal(new Set(soundTools.map(tool=>tool.destination)).size, soundTools.length);
  assert.deepEqual(tools('Favorites'), ['voice-clone']);
  assert.deepEqual(tools('Recent'), ['voice-isolate']);
  assert.doesNotMatch(render('All','video') + render('All','image'), /data-tool="voice-clone"/);
});

test('every sound app has a distinct cover that follows it to favorites and recent tools', () => {
  const ids = soundTools.map(tool => tool.id);
  const covers = (filter: string) => {
    const html = renderToStaticMarkup(<ToolDirectory media="audio" entries={soundTools} filter={filter}
      open={idle} favorites={ids} recent={ids} toggle={idle} change={idle}/>);
    return html.split('<article').slice(1).map((card, i) => {
      assert.ok(card.includes('data-tool="' + ids[i] + '"'));
      const src = card.match(/<img [^>]*src="([^"]+)"/)?.[1];
      assert.ok(src && existsSync('public' + src), ids[i]);
      return src;
    });
  };
  const all = covers('All');
  assert.equal(new Set(all).size, ids.length);
  assert.deepEqual(covers('Favorites'), all);
  assert.deepEqual(covers('Recent'), all);
});

test('Sound apps list one card per workflow and carry over old favorites and recents', () => {
  const html = renderToStaticMarkup(<ToolDirectory media="audio" entries={soundTools} filter="All"
    open={idle} favorites={[]} recent={[]} toggle={idle} change={idle}/>);
  assert.doesNotMatch(html, /ElevenLabs|Grok|MiniMax|Fish Audio|Qwen|voice-professional|voice-remix/i);
  assert.match(html, /aria-label="Clone a Voice"/);
  assert.match(html, /aria-label="Voice Changer and Remixer"/);
  assert.deepEqual(restoreToolList(['voice-remix','voice-professional','voice-clone','voice-grok','crop','voice-changer']),
    ['voice-changer','voice-clone','crop']);
  assert.deepEqual(restoreToolList(null), []);
  assert.equal(soundDestination('voice-grok'), 'grok');
  assert.equal(soundDestination('voice-remix'), 'remix');
  assert.equal(soundDestination('voice-professional'), 'professional');
});

test('clone and voice editing modes announce their selection and recording requirements', () => {
  const clone = (engine: string) => renderToStaticMarkup(<CloneModes engine={engine} value="professional" onChange={idle}/>);
  assert.match(clone('elevenlabs'), /1–2 min/);
  assert.match(clone('grok-tts'), /90–120 seconds/);
  assert.match(clone('wavespeed:qwen3-clone'), /3–15 sec/);
  assert.match(clone('elevenlabs'), /30\+ min.*verification/);
  assert.match(clone('elevenlabs'), /aria-pressed="true"[^>]*aria-label="Professional Voice Clone"/);
  const editor = renderToStaticMarkup(<ChangeModes value="remix" onChange={idle}/>);
  assert.match(editor, /aria-pressed="false"[^>]*aria-label="Voice Changer"/);
  assert.match(editor, /aria-pressed="true"[^>]*aria-label="Voice Remixer"/);
});
