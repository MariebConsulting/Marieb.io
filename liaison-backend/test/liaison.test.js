import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/liaison.js';
test('retired endpoint never calls a paid provider',()=>{
  const original=globalThis.fetch;
  globalThis.fetch=()=>{throw new Error('Unexpected network call')};
  try{
    for (const method of ['GET','POST','OPTIONS']) {
      const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body;return this}};
      handler({method,body:{action:'chat'}},res);
      assert.equal(res.code,410);
      assert.match(res.body.error,/retired/);
    }
  }finally{globalThis.fetch=original}
})
