/** Run against a seeded disposable local database and API; never production. */
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const base = process.env.TRAINING_TEST_API || 'http://127.0.0.1:4019/api';
const dbUrl = new URL(process.env.DATABASE_URL);
assert(['localhost', '127.0.0.1'].includes(dbUrl.hostname) && /test|verify|codex_training/.test(dbUrl.pathname), 'Disposable local test database required');
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Local API required');
const db = new PrismaClient();
let checks = 0;
async function request(path, token, business, method = 'GET', body, expected = 200) {
 const r = await fetch(base + path, {method, headers: {'Content-Type':'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {}), ...(business ? {'X-Business-Id':business} : {})}, ...(body === undefined ? {} : {body:JSON.stringify(body)})});
 const data = await r.json().catch(()=>null);
 assert.equal(r.status, expected, `${method} ${path}: ${JSON.stringify(data)}`); checks++; return data;
}
async function login(email) { return (await request('/auth/login',null,null,'POST',{email,password:'Demo123!'})).accessToken; }
async function main() {
 const token = await login('training@drawlead.os');
 const businesses = await db.business.findMany({where:{account:{slug:'brightpath-academy'}}});
 assert.equal(businesses.length,12); checks++;
 const endpoints = ['settings','options','dashboard','reports','enquiries','admissions','learners','courses','batches','sessions','staff','materials','assignments','progress','assessments','results','certificates','invoices','payments','expenses'];
 for (const b of businesses) {
  for (const endpoint of endpoints) await request('/training/'+endpoint,token,b.id);
  assert(await db.trainingCourse.count({where:{businessId:b.id}})>0); checks++;
 }
 console.log('All 12 subcategories: API pages and sample courses passed');
 const b = businesses.find(x=>x.industryKey.endsWith('.language-teaching')); const id=b.id;
 const other = businesses.find(x=>x.id!==id);
 const course = await request('/training/courses',token,id,'POST',{name:'Verification Course',status:'PUBLISHED',fee:10000,taxRate:18,admissionFee:0,certification:true,minAttendance:0},201);
 const enquiry = await request('/training/enquiries',token,id,'POST',{name:'Verification Learner',phone:'9000000011',courseId:course.id},201);
 const admission = await request(`/training/enquiries/${enquiry.id}/admit`,token,id,'POST',{courseId:course.id,fee:10000,discount:1000,raiseInvoice:true},201);
 const enrollment = await db.trainingEnrollment.findFirstOrThrow({where:{leadId:enquiry.id}});
 const fee = await db.trainingFee.findFirstOrThrow({where:{enrollmentId:enrollment.id},include:{invoice:true}});
 assert.equal(fee.invoice.total,10620); checks++;
 await request(`/training/enquiries/${enquiry.id}/admit`,token,id,'POST',{courseId:course.id},409);
 await request(`/training/invoices/${fee.invoiceId}/payments`,token,id,'POST',{amount:10621,method:'Cash'},400);
 await request(`/training/invoices/${fee.invoiceId}/payments`,token,id,'POST',{amount:5000,method:'UPI'},201);
 await request(`/training/invoices/${fee.invoiceId}/refund`,token,id,'POST',{amount:1000,method:'UPI',reason:'Verification refund'},201);
 const invoice = await db.invoice.findUniqueOrThrow({where:{id:fee.invoiceId}});
 assert.equal(invoice.amountPaid,4000); assert.equal(invoice.status,'VOID');checks+=2;
 await request(`/training/invoices/${fee.invoiceId}`,token,other.id,'GET',undefined,404);
 await request('/training/enquiries',token,other.id,'POST',{name:'Foreign reference',courseId:course.id},400);
 const trainer = await request('/training/staff',token,id,'POST',{name:'Verification Trainer',role:'Trainer',kind:'TRAINER'},201);
 const startAt = new Date(Date.now()+7*86400000).toISOString();
 const demo = {kind:'DEMO',trainerId:trainer.id,courseId:course.id,startAt,durationMins:60,room:'Verification '+trainer.id};
 await request(`/training/enquiries/${enquiry.id}/demo`,token,id,'POST',demo,201);
 await request(`/training/enquiries/${enquiry.id}/demo`,token,id,'POST',demo,409);
 await request('/training/sessions',token,id,'POST',{...demo,title:'Clashing calendar session',leadId:enquiry.id},409);
 const progress = await request('/training/progress',token,id,'POST',{learnerId:enrollment.learnerId,enrollmentId:enrollment.id,kind:'GOAL',title:'Communication goal'},201);
 await request(`/training/progress/${progress.id}`,token,id,'PATCH',{status:'COMPLETED',progressPct:100});
 const assessment = await request('/training/assessments',token,id,'POST',{courseId:course.id,title:'Verification assessment',kind:'FINAL',maxScore:100,passScore:40},201);
 await request(`/training/assessments/${assessment.id}/results`,token,id,'PUT',{results:[{learnerId:enrollment.learnerId,score:90,status:'EVALUATED'}],publish:true});
 await request('/training/admissions/'+enrollment.id,token,id,'PATCH',{status:'COMPLETED'});
 const issued = await Promise.all([1,2].map(()=>fetch(base+'/training/certificates',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'X-Business-Id':id},body:JSON.stringify({enrollmentId:enrollment.id})})));
 assert.deepEqual(issued.map(r=>r.status).sort(),[201,400]);checks++;
 const certificate = await issued.find(r=>r.status===201).json();
 const verified = await request('/training/certificates/verify/'+certificate.verifyCode,token,id);
 assert.equal(verified.id,certificate.id);checks++;
 await request('/training/certificates/'+certificate.id+'/revoke',token,id,'POST',{reason:'Verification revocation'},201);
 const revoked = await request('/training/certificates/verify/'+certificate.verifyCode,token,id);
 assert.equal(revoked.status,'REVOKED');checks++;
 const scopedToken = await login('trainer.training@drawlead.os');
 await request('/training/invoices',scopedToken,id,'GET',undefined,403);
 await request('/training/settings',scopedToken,id,'PUT',{taxRate:0},403);
 const scoped = await request('/training/sessions',scopedToken,id);
 const trainerUser = await db.user.findUniqueOrThrow({where:{email:'trainer.training@drawlead.os'}});
 const ownStaff = await db.trainingStaff.findMany({where:{businessId:id,userId:trainerUser.id}});
 assert(scoped.rows.every(s=>ownStaff.some(t=>t.id===s.trainerId)));checks++;
 const original = await request('/training/settings',token,id);
 await request('/training/settings',token,id,'PUT',{operations:original.operations.map(o=>o.key==='courses'?{...o,label:'Verification Programs'}:o)});
 const untouched = await request('/training/settings',token,other.id);
 assert(!untouched.operations.some(o=>o.label==='Verification Programs'));checks++;
 await request('/training/settings',token,id,'PUT',{operations:original.operations});
 const {seedTrainingDemo}=require('../dist-scripts/prisma/seed-training');
 const before=await db.trainingCourse.count(); await seedTrainingDemo(db);assert.equal(await db.trainingCourse.count(),before);checks++;
 console.log(`PASS: ${checks} Training & Coaching integration checks`);
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());
