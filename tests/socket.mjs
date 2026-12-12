import net from 'node:net';
import {randomBytes} from 'node:crypto';
// Minimal local CDP WebSocket transport: masked client text, server frame parsing.
export async function connect(url, receive) {
  const u=new URL(url), socket=net.connect(Number(u.port),u.hostname);
  let buffer=Buffer.alloc(0), upgraded=false;
  let closing=false;
  socket.on('error',error=>{if(!closing)console.error('CDP socket:',error.message);});
  let ready;
  const connected=new Promise(resolve=>ready=resolve);
  socket.on('connect',()=>socket.write(`GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
  socket.on('data',chunk=>{
    buffer=Buffer.concat([buffer,chunk]);
    if(!upgraded){const end=buffer.indexOf('\r\n\r\n');if(end<0)return;buffer=buffer.subarray(end+4);upgraded=true;ready();}
    while(buffer.length>=2){
      let length=buffer[1]&127, offset=2;
      if(length===126){if(buffer.length<4)return;length=buffer.readUInt16BE(2);offset=4;}
      if(length===127){if(buffer.length<10)return;length=Number(buffer.readBigUInt64BE(2));offset=10;}
      if(buffer.length<offset+length)return;
      const opcode=buffer[0]&15,payload=buffer.subarray(offset,offset+length);
      buffer=buffer.subarray(offset+length);
      if(opcode===1)receive({data:payload.toString()});
    }
  });
  await connected;
  return {close:()=>{closing=true;socket.end();},send(text){
    const payload=Buffer.from(text),mask=randomBytes(4);
    const header=Buffer.alloc(payload.length<126?2:4);header[0]=129;
    if(payload.length<126)header[1]=128|payload.length;else{header[1]=254;header.writeUInt16BE(payload.length,2);}
    const encoded=Buffer.from(payload);for(let i=0;i<encoded.length;i++)encoded[i]^=mask[i%4];
    socket.write(Buffer.concat([header,mask,encoded]));
  }};
}
