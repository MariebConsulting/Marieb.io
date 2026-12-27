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
