import fs from "node:fs"; import {parseSitemap} from "@/lib/discovery/sitemap"; import {worthReading,wordsIn} from "@/lib/discovery/career-address";
const m=parseSitemap(fs.readFileSync("/tmp/claude-0/s/184184154939/scratchpad/ey.xml","utf8"))!; const g:Record<string,string[]>={};
for(const e of m.entries){(g[String(worthReading(e.url))]??=[]).push(wordsIn(e.url))}
for(const k in g){console.log("##",k,g[k]!.length); for(let i=0;i<28;i++)console.log("  ",g[k]![Math.floor(Math.random()*g[k]!.length)])}
