'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {project,combine}=require('../src/telemetry/campaign');
const root=path.join(__dirname,'..');
const source=process.argv[2]||path.join(root,'data/lab-campaign.json');
const raw=JSON.parse(fs.readFileSync(source,'utf8'));
let report=project(raw);
if(report?.status!=='complete'||!report.jobs.length||report.jobs.length!==raw.jobs.length||report.jobs.some(j=>!j.result))throw Error('Incomplete campaign batch');
if(process.argv[3]){
  const extra=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
  const merged=combine(report,project(extra));
  if(merged===report||merged.status!=='complete'||merged.jobs.some(j=>!j.result)||merged.jobs.length!==report.jobs.length+extra.jobs.length)throw Error('Incomplete or mismatched comparison');
  report=merged;
}
const file=path.join(root,'public/lab/campaign.json');
fs.writeFileSync(file+'.tmp',JSON.stringify(report)+'\n');
fs.renameSync(file+'.tmp',file);
console.log('Published local snapshot',report.hash,report.jobs.length);
