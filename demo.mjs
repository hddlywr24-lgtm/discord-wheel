import {writeFile} from 'node:fs/promises';
import {wheelArt} from './design.mjs';
await writeFile(new URL('./preview.svg',import.meta.url),wheelArt(Array.from({length:12},(_,i)=>String(i+1))).preview);
