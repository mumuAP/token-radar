import {existsSync} from 'node:fs';
import {join} from 'node:path';
export function candidates(platform=process.platform, env=process.env){
  const native=platform==='win32'
    ? [env.PROGRAMFILES,env['PROGRAMFILES(X86)'],env.LOCALAPPDATA].filter(Boolean).map(p=>join(p,'Google/Chrome/Application/chrome.exe'))
    : platform==='darwin'?['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    : ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
  const names=platform==='win32'?['chrome.exe','chromium.exe']:['chrome','chromium','chromium-browser','google-chrome'];
  return [env.CHROME_PATH,...native,...(env.PATH||'').split(platform==='win32'?';':':').flatMap(p=>names.map(n=>join(p,n)))].filter(Boolean);
}
export function chromePath(){
  const found=candidates().find(existsSync);
  if(!found)throw Error('找不到 Chrome，请通过 CHROME_PATH 指定浏览器可执行文件。');
  return found;
}
