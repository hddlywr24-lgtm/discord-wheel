import {wheelArt,resultArt} from './design.mjs';
import assert from 'node:assert/strict';
for(const n of [2,12,15,36,72,100,1000]){
  const names=Array.from({length:n},(_,i)=>'משתתף '+(i+1));
  const art=wheelArt(names);
  assert.ok(art.disc.includes('<svg'));
  assert.ok(art.preview.includes('FORTUNE CLUB'));
  assert.ok(resultArt(n-1,names[n-1]).includes('#'+n));
}
console.log('Design checks passed');
