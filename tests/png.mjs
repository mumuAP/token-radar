import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
for(const file of readdirSync('screenshots-v3')){
  const b=readFileSync('screenshots-v3/'+file);
  assert.equal(b.readUInt16BE(0),0xffd8);
  assert.equal(b.readUInt16BE(b.length-2),0xffd9);
  assert(b.length<=512*1024);
}
console.log('PASS complete JPEG signatures and size');
