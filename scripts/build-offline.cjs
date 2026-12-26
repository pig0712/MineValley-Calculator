// node scripts/build-offline.cjs [output folder]
// Inline only the source files linked by index.html and the images they reference.
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const marker="<!-- MineValley Workshop offline build -->";
const assets=new Map(),cssImages=new Map();
function local(base,ref){
  const target=path.resolve(base,ref),rel=path.relative(root,target);
  if(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep)||/^[a-z]+:/i.test(ref))throw Error("외부 경로 · "+ref);
  return target;
}
function read(file){return fs.readFileSync(file,"utf8").replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");}
function data(file){
  const type={".webp":"image/webp",".png":"image/png",".woff2":"font/woff2"}[path.extname(file)];
  if(!type)throw Error("지원하지 않는 파일 · "+file);
  if(!assets.has(file))assets.set(file,"data:"+type+";base64,"+fs.readFileSync(file).toString("base64"));
  return assets.get(file);
}
function stylesheet(ref){
  const file=local(root,ref);
  const css=read(file).replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g,(_,url)=>{
    if(/^(?:data:|#)/.test(url))return _;
    const asset=local(path.dirname(file),url);
    if(!cssImages.has(asset))cssImages.set(asset,"--packed-image-"+cssImages.size);
    return "var("+cssImages.get(asset)+")";
  });
  if(/<\/style/i.test(css)||/@import/i.test(css))throw Error("스타일 경로 확인 · "+ref);
  return "<style>\n"+css+"\n</style>";
}
function script(ref){
  let js=read(local(root,ref));
  if(ref==="src/data/icons.js"){
    js=js.replace(/(["'])(assets\/[^"']+\.(?:png|webp))\1/g,(_,q,key)=>q+data(local(root,key))+q);
  }
  if(/<\/script/i.test(js))throw Error("인라인 스크립트 확인 · "+ref);
  new vm.Script(js,{filename:ref});
  return "<script>\n"+js+"\n</script>";
}
function build(dir){
  assets.clear();cssImages.clear();
  const scripts=[];
  let html=read(path.join(root,"index.html"))
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,ref)=>stylesheet(ref))
    .replace(/^[ \t]*<script defer src="([^"]+)"><\/script>\s*$/gm,(_,ref)=>{scripts.push(script(ref));return "";});
  if(!scripts.length||!cssImages.size||!html.includes("</body>")||/<script\b[^>]+\bsrc=|<link\b[^>]+stylesheet/i.test(html))
    throw Error("index.html의 로딩 순서나 속성을 확인하세요.");
  const vars=[...cssImages].map(([file,name])=>name+':url("'+data(file)+'");').join("");
  html=html.replace("<head>",()=>"<head>\n  "+marker)
    .replace("</head>",()=>"<style>:root{"+vars+"}</style>\n</head>")
    .replace("</body>",()=>scripts.join("\n")+"\n</body>");
  fs.mkdirSync(dir,{recursive:true});
  const target=path.join(dir,"마인밸리 공방.html");
  if(fs.existsSync(target)&&!read(target).slice(0,300).includes(marker))throw Error("같은 이름의 다른 파일이 있습니다 · "+target);
  fs.writeFileSync(target,html,"utf8");
  return {target,bytes:Buffer.byteLength(html),assets:assets.size,scripts:scripts.length};
}
module.exports={build};
if(require.main===module){
  const b=build(path.resolve(process.argv[2]||path.join(root,"dist")));
  console.log(`${b.target}\n${b.assets} assets · ${b.scripts} scripts · ${b.bytes.toLocaleString("en-US")} bytes`);
}
