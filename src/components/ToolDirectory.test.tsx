import React from 'react';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {existsSync} from 'node:fs';
import {shelves} from './toolCatalog';
import ToolDirectory from './ToolDirectory';

const cards = shelves.flatMap(s => s.cards);
const idle = () => {};
const render = (filter:string, examples=false) => renderToStaticMarkup(
  <ToolDirectory entries={[]} open={idle} favorites={['crop']} recent={['join','look']} toggle={idle}
    examples={examples} setExamples={idle} change={idle} filter={filter}/>
);
test('All shows every tool once without a search or category selection',()=>{
  const html=render('All');
  assert.equal(new Set(cards.map(c=>c[0])).size,cards.length);
  assert.equal(html.match(/<article/g)?.length,cards.length);
  assert.equal(html.match(/<details/g)?.length,cards.length);
  assert.equal(render('All',true).match(/<details open/g)?.length,cards.length);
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
