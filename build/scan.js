const fs=require("fs"),JSZip=require("jszip");
(async()=>{const z=await JSZip.loadAsync(fs.readFileSync(process.argv[2]));
const files=Object.keys(z.files).filter(f=>/^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a,b)=>+a.match(/\d+/)[0]-+b.match(/\d+/)[0]);
for(const f of files){const x=await z.file(f).async("string");
 const sps=x.match(/<p:sp>[\s\S]*?<\/p:sp>/g)||[];
 sps.forEach(sp=>{if(/<p:ph\s/.test(sp)&&!/<a:t>[^<]+<\/a:t>/.test(sp))console.log(f,"EMPTY PLACEHOLDER",(sp.match(/<p:ph\s[^>]*>/)||[""])[0]);});
 const txt=(x.match(/<a:t>([^<]*)<\/a:t>/g)||[]).map(t=>t.slice(5,-6)).join(" ");
 if(/undefined|NaN|TODO|\[insert|\*\*|lorem|null/i.test(txt))console.log(f,"SUSPECT TEXT:",txt.slice(0,200));
}
const notes=Object.keys(z.files).filter(f=>/notesSlide\d+\.xml$/.test(f));
for(const f of notes){const t=(await z.file(f).async("string")).match(/<a:t>([^<]*)<\/a:t>/g)||[];const s=t.join(" ");if(/\[[a-z ]+\]|TODO|undefined/i.test(s))console.log(f,"NOTE SUSPECT:",s.match(/.{0,40}(\[[a-z ]+\]|TODO|undefined).{0,40}/i)[0]);}
console.log("scanned",files.length,"slides");})();
