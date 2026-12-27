import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/liaison.js';
process.env.XAI_API_KEY='TEST-ONLY';
const originalFetch=globalThis.fetch;
function makeReq(body,origin='https://marieb.io',method='POST'){return {body,method,headers:{origin,'x-vercel-forwarded-for':'192.0.2.10'}}}
async function call(req){const res={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(body){this.body=body;return this},end(){return this}};await handler(req,res);return res}
test('chat, consent, recipient-gate, send, origin and input validation',async()=>{
 let formCalls=0;globalThis.fetch=async(url,options)=>{if(url.includes('api.x.ai')){const outbound=JSON.parse(options.body);assert(!options.body.includes('someone@example.com'));assert.equal(outbound.response_format.type,'json_schema');return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({reply:'What equipment is involved?',summary:'Manufacturer wants training guidance.',ready:true})}}]}),{status:200})}if(url.includes('formspree.io')){formCalls++;const payload=JSON.parse(options.body);assert.equal(payload.subject,'Marieb.io | New project inquiry');assert.equal(payload.email,'test@example.com');assert.equal(payload.friction,'Manufacturer wants training guidance.');return new Response('{}',{status:200})}throw Error('Unexpected network')}
 try{
 const deny=await call(makeReq({action:'chat',area:'custom',message:'Hello'},'https://invalid.example'));assert.equal(deny.statusCode,403);
 const bad=await call(makeReq({action:'chat',area:'invalid',message:'Hello'}));assert.equal(bad.statusCode,400);
 const chat=await call(makeReq({action:'chat',area:'manufacturer',message:'Need product support; someone@example.com'}));assert.equal(chat.statusCode,200);assert(chat.body.token);assert(chat.body.ready);
 const lead={action:'submit',token:chat.body.token,name:'Test Contact',email:'test@example.com',summary:chat.body.summary,approved:true};
 const tampered=await call(makeReq({...lead,token:chat.body.token+'bad'}));assert.equal(tampered.statusCode,400);
 // Simulate user review delay without waiting.
 await new Promise(r=>setTimeout(r,1050));
 const noConsent=await call(makeReq({...lead,approved:false}));assert.equal(noConsent.statusCode,400);
 delete process.env.LEAD_DELIVERY_ENABLED;const blocked=await call(makeReq(lead));assert.equal(blocked.statusCode,503);assert.equal(formCalls,0);
 process.env.LEAD_DELIVERY_ENABLED='true';const sentReq=makeReq(lead);sentReq.headers['x-vercel-forwarded-for']='192.0.2.11';const sent=await call(sentReq);assert.equal(sent.statusCode,200);assert.equal(sent.body.sent,true);assert.equal(formCalls,1);
 }finally{globalThis.fetch=originalFetch;delete process.env.LEAD_DELIVERY_ENABLED}
})
test('direct inquiries work without Grok; Turnstile rejects absent, wrong and replayed verification',async()=>{
 let grokCalls=0,formCalls=0,checks=0;
 delete process.env.XAI_API_KEY;process.env.LEAD_DELIVERY_ENABLED='true';process.env.TURNSTILE_SITE_KEY='PUBLIC_TEST';process.env.TURNSTILE_SECRET_KEY='SECRET_TEST';
 globalThis.fetch=async(url,options)=>{if(url.includes('siteverify')){checks++;const body=JSON.parse(options.body);assert.equal(body.secret,'SECRET_TEST');const valid=body.response==='valid'&&checks===2;return new Response(JSON.stringify({success:valid,hostname:'marieb.io',action:'marieb_liaison'}))}if(url.includes('formspree.io')){formCalls++;assert.equal(JSON.parse(options.body).source,'Marieb Direct Inquiry');return new Response('{}',{status:200})}grokCalls++;throw Error('Unexpected upstream')};
 try{
 const make=(body,ip)=>{const req=makeReq(body);req.headers['x-vercel-forwarded-for']=ip;return req};
 const lead={action:'submit_plain',area:'manufacturer',name:'Test',email:'test@example.com',summary:'Product guide',approved:true};
 const health=await call(makeReq(null,undefined,'GET'));assert.equal(health.body.configured,false);assert.deepEqual(health.body.turnstile,{siteKey:'PUBLIC_TEST',required:true});assert(!JSON.stringify(health.body).includes('SECRET_TEST'));
 assert.equal((await call(make(lead,'192.0.2.20'))).statusCode,403);
 assert.equal((await call(make({...lead,turnstileToken:'bad'},'192.0.2.21'))).statusCode,403);
 assert.equal((await call(make({...lead,turnstileToken:'valid'},'192.0.2.22'))).statusCode,200);
 assert.equal((await call(make({...lead,turnstileToken:'valid'},'192.0.2.23'))).statusCode,403);
 assert.equal(formCalls,1);assert.equal(grokCalls,0);
 }finally{globalThis.fetch=originalFetch;delete process.env.LEAD_DELIVERY_ENABLED;delete process.env.TURNSTILE_SITE_KEY;delete process.env.TURNSTILE_SECRET_KEY;process.env.XAI_API_KEY='TEST-ONLY'}
})
