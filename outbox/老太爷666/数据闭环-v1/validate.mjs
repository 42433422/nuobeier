import fs from "node:fs";
import path from "node:path";
import {schemas,validate} from "./validator.mjs";
const [configPath,inputDir,outputDir]=process.argv.slice(2);
if(!configPath||!inputDir||!outputDir){console.error("Usage: node validate.mjs config.json LOCAL_INPUT LOCAL_OUTPUT");process.exit(2)}
const cfg=JSON.parse(fs.readFileSync(configPath,"utf8"));const tables={};for(const n of Object.keys(schemas)){try{tables[n]=fs.readFileSync(path.join(inputDir,n),"utf8")}catch(e){if(e.code!=="ENOENT")throw e}}
const r=validate(cfg,tables,schemas);fs.mkdirSync(outputDir,{recursive:true});const {prepared,...summary}=r;
fs.writeFileSync(path.join(outputDir,"validation.json"),JSON.stringify(summary,null,2)+"\n");
const dest=path.join(outputDir,"validated_endpoints.json");if(r.ready_for_complete_data_analysis){fs.writeFileSync(dest,JSON.stringify({config:cfg,report:summary,records:prepared},null,2)+"\n")}else{fs.rmSync(dest,{force:true})}
console.log(JSON.stringify(summary,null,2));process.exitCode=r.ready_for_complete_data_analysis?0:2;
