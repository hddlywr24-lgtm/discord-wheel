import {writeFile} from 'node:fs/promises';
import {layers} from './art.mjs';
await writeFile(new URL('./preview.svg',import.meta.url),layers(['Maya','Dan','Noa','Ariel','Lior','Tomer','Niv','Gal']).preview);
