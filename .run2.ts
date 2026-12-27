import fs from "node:fs"; import {parseRegister} from "@/lib/discovery/register"; import {CAREER_SITES} from "@/content/sources/careers";
const names=CAREER_SITES.flatMap(s=>s.ukRegisterName??[]); const e=parseRegister(fs.readFileSync("/tmp/claude-0/s/184184154939/scratchpad/reg/r.csv","utf8"),names)!; const got=new Set(e.map(x=>x.name.trim().toLowerCase()));
console.log(names.length, names.filter(n=>!got.has(n.toLowerCase())), CAREER_SITES.length);
