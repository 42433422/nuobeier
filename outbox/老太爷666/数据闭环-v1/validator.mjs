// Validates local observed study data. No real records are included in the repository.
export const schemas={
  "participants.csv": [
    "participant_id",
    "group",
    "team_code",
    "age_years",
    "weight_kg",
    "training_years"
  ],
  "opportunities.csv": [
    "participant_id",
    "visit",
    "opportunity_id",
    "rater1_error",
    "rater2_error",
    "adjudicated_error",
    "missing_reason"
  ],
  "strength.csv": [
    "participant_id",
    "visit",
    "exercise",
    "one_rm_kg",
    "missing_reason"
  ],
  "speed.csv": [
    "participant_id",
    "visit",
    "exercise",
    "load_kg",
    "rep",
    "mean_concentric_m_s",
    "missing_reason"
  ],
  "sessions.csv": [
    "participant_id",
    "session_no",
    "status",
    "planned_reps",
    "completed_reps",
    "total_load_kg",
    "rpe",
    "reason"
  ],
  "adverse_events.csv": [
    "participant_id",
    "event_id",
    "severity",
    "relatedness",
    "action",
    "resolved"
  ],
  "event_surveillance.csv": [
    "participant_id",
    "visit",
    "reviewed",
    "event_count",
    "missing_reason"
  ]
};
export function parseCsv(s){s=s.replace(/^\uFEFF/,"");let rows=[],row=[],v="",quoted=false;for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){v+='"';i++}else quoted=false}else v+=c}else if(c==='"'){if(v.length)throw Error("unexpected quote");quoted=true}else if(c===","){row.push(v);v=""}else if(c==="\r"||c==="\n"){if(c==="\r"&&s[i+1]==="\n")i++;row.push(v);rows.push(row);row=[];v=""}else v+=c}if(quoted)throw Error("unclosed quote");if(row.length||v){row.push(v);rows.push(row)}return rows.filter(x=>x.some(y=>y!==""))}
export function validate(config,tables,schemas){
 const errors=[],blockers=[],warnings=[],groups={VBT:0,PBT:0,CONTROL:0},subjects=new Map(),obs=new Map(),prepared=[],ready={};
 const err=x=>errors.push(x), block=x=>blockers.push(x), warn=x=>warnings.push(x);
 const bit=x=>x==="0"||x==="1", num=x=>x!==""&&Number.isFinite(Number(x)), positive=x=>num(x)&&Number(x)>0, nonnegative=x=>num(x)&&Number(x)>=0, integer=x=>nonnegative(x)&&Number.isInteger(Number(x)), code=x=>/^[A-Za-z0-9_-]{1,64}$/.test(x), visits=["baseline","week6"], exercises=["squat","standing_press"];
 const rows={};for(const [name,cols] of Object.entries(schemas)){try{let a=parseCsv(tables[name]??"");if(!a.length||JSON.stringify(a[0])!==JSON.stringify(cols)){err(name+": missing or incorrect header");rows[name]=[];continue}rows[name]=a.slice(1).flatMap((r,i)=>{if(r.length!==cols.length){err(name+" row "+(i+2)+": column count");return []}return [Object.fromEntries(cols.map((c,k)=>[c,r[k].trim()]))]})}catch(e){err(name+": "+e.message);rows[name]=[]}}
 if(config.schema_version!==1)err("Unsupported schema");
 if(config.study_status!=="observed")block("No confirmed observed dataset");
 if(config.ethics_approved!==true||!config.ethics_reference)block("Ethics approval/reference missing");
 if(config.protocol_locked!==true||!config.protocol_version)block("Protocol not locked");
 if(!["dragon","high_pole_lion"].includes(config.project))block("Sport not confirmed");
 if(!Number.isInteger(config.target_per_group)||config.target_per_group<2)block("Final approved target sample size missing");
 let ids=Array.isArray(config.opportunity_ids)?config.opportunity_ids:[];if(!ids.length||ids.some(x=>typeof x!=="string"||!code(x))||new Set(ids).size!==ids.length)block("Approved unique opportunity list missing or invalid");
 const key=(...x)=>x.join("|");
 for(const p of rows["participants.csv"]){let id=p.participant_id;if(!code(id)){err("Invalid participant code");continue}if(subjects.has(id)){err("Duplicate participant "+id);continue}if(!Object.hasOwn(groups,p.group)){err("Invalid group "+id);continue}if(!code(p.team_code))err("Invalid/missing team code "+id);if(!integer(p.age_years)||+p.age_years<18||+p.age_years>100||!positive(p.weight_kg)||!num(p.training_years)||+p.training_years<1||+p.training_years>+p.age_years)err("Invalid participant demographics "+id);subjects.set(id,p);groups[p.group]++}
 if(!subjects.size)block("No participants");for(let g of Object.keys(groups)){if(!groups[g])block("Empty group "+g);else if(Number.isInteger(config.target_per_group)&&groups[g]<config.target_per_group)warn("Recruitment below approved target: "+g)}
 let rawAgree=0,rawPaired=0,ones1=0,ones2=0, missingOp=0;for(const o of rows["opportunities.csv"]){let id=o.participant_id,k=key(id,o.visit,o.opportunity_id);if(!subjects.has(id)||!visits.includes(o.visit)||!ids.includes(o.opportunity_id)){err("Unrecognized opportunity "+k);continue}if(obs.has(k)){err("Duplicate opportunity "+k);continue}let a=o.rater1_error,b=o.rater2_error,d=o.adjudicated_error;let val=null;if(o.missing_reason){if(a!==""||b!==""||d!=="")err("Missing opportunity contains scores "+k);missingOp++}else if(!bit(a)||!bit(b)){err("Both independent binary ratings required "+k)}else{rawPaired++;ones1+=+a;ones2+=+b;if(a===b){rawAgree++;if(d!==""&&d!==a)err("Adjudication contradicts agreement "+k);val=+a}else if(!bit(d)){err("Disagreement requires blind adjudication "+k)}else val=+d}obs.set(k,val)}
 let incomplete=0,missingRows=0;for(const [id,p] of subjects){let row={participant_id:id,group:p.group,team_code:p.team_code,age_years:+p.age_years,weight_kg:+p.weight_kg,training_years:+p.training_years};for(const visit of visits){let n=0,e=0;for(let oid of ids){let k=key(id,visit,oid);if(!obs.has(k)){missingRows++;continue}let v=obs.get(k);if(v!==null){n++;e+=v}}row[visit+"_n"]=n;row[visit+"_errors"]=e;row[visit+"_error_pct"]=n>0&&n===ids.length?100*e/n:null}if(row.baseline_error_pct===null||row.week6_error_pct===null)incomplete++;prepared.push(row)}
 if(missingRows)err("Missing expected opportunity records: "+missingRows+" (record explicit missing reasons, not zeros)");
 if(incomplete)block("Incomplete primary endpoints: "+incomplete+"; finalize prespecified missing-data analysis before primary inference");
 let counts={};const unique=new Map();function secondary(name,keyFields,check){let seen=new Set();let n=0;for(const r of rows[name]){let k=key(...keyFields.map(x=>r[x]));if(!subjects.has(r.participant_id)){err(name+": orphan record "+k);continue}if(seen.has(k)){err(name+": duplicate "+k);continue}seen.add(k);check(r,k);n++}counts[name]=n;unique.set(name,seen)}
 secondary("strength.csv",["participant_id","visit","exercise"],(r,k)=>{if(!visits.includes(r.visit)||!exercises.includes(r.exercise)||!(r.missing_reason?r.one_rm_kg==="":positive(r.one_rm_kg)))err("Invalid strength "+k)});
 secondary("speed.csv",["participant_id","visit","exercise","load_kg","rep"],(r,k)=>{if(!visits.includes(r.visit)||!exercises.includes(r.exercise)||!positive(r.load_kg)||!integer(r.rep)||+r.rep<1||!(r.missing_reason?r.mean_concentric_m_s==="":positive(r.mean_concentric_m_s)))err("Invalid speed "+k)});
 secondary("sessions.csv",["participant_id","session_no"],(r,k)=>{if(subjects.get(r.participant_id).group==="CONTROL"||!integer(r.session_no)||+r.session_no<1||+r.session_no>18||!["completed","partial","missed"].includes(r.status)||!integer(r.planned_reps)||!integer(r.completed_reps)||+r.completed_reps>+r.planned_reps||!nonnegative(r.total_load_kg)||!(r.rpe===""||(num(r.rpe)&&+r.rpe>=0&&+r.rpe<=10))||(r.status==="missed"&&(+r.completed_reps!==0||+r.total_load_kg!==0))||(r.status!=="completed"&&!r.reason))err("Invalid intervention session "+k)});
 const aeCounts=new Map();secondary("adverse_events.csv",["participant_id","event_id"],(r,k)=>{if(!code(r.event_id)||!["mild","moderate","severe","serious"].includes(r.severity)||!["unrelated","possible","probable","definite","unknown"].includes(r.relatedness)||!r.action||!bit(r.resolved))err("Invalid adverse event "+k);aeCounts.set(r.participant_id,(aeCounts.get(r.participant_id)||0)+1)});
 secondary("event_surveillance.csv",["participant_id","visit"],(r,k)=>{if(!["baseline","week6"].includes(r.visit)||!bit(r.reviewed)||!(r.reviewed==="1"?integer(r.event_count)&&!r.missing_reason:r.event_count===""&&!!r.missing_reason))err("Invalid event surveillance "+k);if(r.visit==="week6"&&r.reviewed==="1"&&+r.event_count!==(aeCounts.get(r.participant_id)||0))err("Event count does not match event log "+k)});
 let lackStrength=0,lackSessions=0,lackSurveillance=0;for(const [id,p] of subjects){for(const visit of visits){for(const exercise of exercises)if(!unique.get("strength.csv").has(key(id,visit,exercise)))lackStrength++;if(!unique.get("event_surveillance.csv").has(key(id,visit)))lackSurveillance++}if(p.group!=="CONTROL")for(let j=1;j<=18;j++)if(!unique.get("sessions.csv").has(key(id,j)))lackSessions++}
 if(lackStrength||lackSessions||lackSurveillance||!counts["speed.csv"])warn("Secondary coverage incomplete; reconcile strength, speed, session and safety logs");
 let po=rawPaired?rawAgree/rawPaired:null,pe=rawPaired?(ones1*ones2+(rawPaired-ones1)*(rawPaired-ones2))/(rawPaired*rawPaired):null;
 let kappa=pe!==null&&pe<1?(po-pe)/(1-pe):null;
 if(kappa===null||kappa<0.75)warn("Rater kappa undefined or below draft calibration target; independent pretrial calibration evidence required");
 return {schema_version:1,ready_for_complete_data_analysis:errors.length===0&&blockers.length===0,errors,blockers,warnings,counts:{participants:subjects.size,groups,expected_opportunities:subjects.size*2*ids.length,paired_ratings:rawPaired,missing_opportunities:missingOp,missing_expected_rows:missingRows,incomplete_endpoints:incomplete,...counts},quality:{raw_agreement:po,kappa,missing_strength_records:lackStrength,missing_session_records:lackSessions,missing_surveillance_records:lackSurveillance},prepared}
}
