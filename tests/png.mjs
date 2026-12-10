import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
function crc(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
for(const file of readdirSync('screenshots')){
 const bytes=readFileSync('screenshots/'+file),idat=[];let offset=8,ended=false;
 while(offset<bytes.length){const n=bytes.readUInt32BE(offset),type=bytes.subarray(offset+4,offset+8).toString();assert.equal(crc(bytes.subarray(offset+4,offset+8+n)),bytes.readUInt32BE(offset+8+n));if(type==='IDAT')idat.push(bytes.subarray(offset+8,offset+8+n));offset+=n+12;if(type==='IEND'){ended=true;break;}}
 assert(ended);assert.equal(offset,bytes.length);const decoded=inflateSync(Buffer.concat(idat));assert(decoded.length>0);
}
console.log('PASS complete PNG chunks, CRC, IEND and image decompression');
