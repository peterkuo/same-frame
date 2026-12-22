// Two nested viewfinder outlines and a lens.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length),input,number(crc32(input))]);
}
mkdirSync('icons',{recursive:true});
for (const n of [180,192,512]) {
  const data = Buffer.alloc((n*3+1)*n);
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const u=(x+.5)/n-.5,v=(y+.5)/n-.5;
    const rect=(a,b)=>Math.hypot(Math.max(0,Math.abs(a)-.15),Math.max(0,Math.abs(b)-.15));
    const front=rect(u+.06,v-.06),back=rect(u-.06,v+.06);
    const lens=Math.hypot(u+.06,v-.06);
    const ink=Math.abs(front-.096)<.023 || Math.abs(lens-.09)<.02;
    const accent=front>.118 && Math.abs(back-.096)<.023;
    data.writeUIntBE(ink ? 0xf9faf7 : accent ? 0xa7e1cb : 0x16191b, y*(n*3+1)+1+x*3, 3);
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([number(n),number(n),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-'+n+'.png',png);
}
