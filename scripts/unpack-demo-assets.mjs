import {readFileSync,mkdirSync,readdirSync,writeFileSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
const dir=new URL("./media-packs/",import.meta.url);
const root=resolve("public");
for(const file of readdirSync(dir).filter(x=>x.endsWith(".mvpack")).sort()){
 const b=readFileSync(new URL(file,dir));const n=b.readUInt32LE(0);const entries=JSON.parse(b.subarray(4,4+n).toString("utf8"));
 for(const {path,offset,length} of entries){const dest=resolve(root,path);if(!dest.startsWith(root+"/")||offset<0||length<0||4+n+offset+length>b.length)throw Error("Invalid demo media manifest");mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,b.subarray(4+n+offset,4+n+offset+length))}
}
