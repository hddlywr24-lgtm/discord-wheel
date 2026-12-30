import { writeFileSync } from 'node:fs';
import { createWheel } from './wheel.js';
const {gif,winner}=createWheel(['VIP','נקודות','פרס','נסה שוב'], 1);
writeFileSync(new URL('./wheel-preview.gif',import.meta.url),gif);
console.log('Preview winner:',winner,'bytes:',gif.length);
