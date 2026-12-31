import {writeFile} from 'node:fs/promises';
import {poster} from './wheel.mjs';
await writeFile(new URL('./preview.png',import.meta.url),poster(12));
