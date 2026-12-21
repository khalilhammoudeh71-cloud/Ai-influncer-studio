import { Star } from 'lucide-react';
import React from 'react';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync} from 'node:fs';
import {shelves} from './toolCatalog';
import ToolDirectory from './ToolDirectory';

const cards = shelves.flatMap(s => s.cards);
const idle = () => {};
const render = (filter:string) => renderToStaticMarkup(
  <ToolDirectory entries={[]} open={idle} favorites={['crop','compare']} recent={['join','compare','look']} toggle={idle}
    change={idle} filter={filter}/>
);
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
