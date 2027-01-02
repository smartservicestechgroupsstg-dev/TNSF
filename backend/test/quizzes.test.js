import assert from 'node:assert/strict';
import test from 'node:test';
import {quizSchema, registerQuizzes} from '../src/quizzes.js';

const q = {prompt:'Which is a planet?',options:['Earth','Sun','Moon'],answerIndex:0,explanation:'Earth orbits the Sun.'};
const quiz = {title:'Planet quiz',topic:'Space',questions:[q]};
test('quiz validation requires complete questions, distinct options and a valid answer',()=>{
  assert.deepEqual(quizSchema.parse({...quiz,status:'approved'}),quiz);
  for(const questions of [[],Array(11).fill(q),[{...q,options:['Sun',' sun ','Moon']}],[{...q,answerIndex:3}],[{...q,explanation:''}]])
    assert.equal(quizSchema.safeParse({...quiz,questions}).success,false);
});
test('guest quizzes enter review and only staff can publish', async()=>{
  const routes = {};
  const app = Object.fromEntries(['get','post','patch'].map(method=>[method,(path,...handlers)=>{routes[method+path]=handlers;}]));
  const calls=[];
  registerQuizzes(app,async(sql,params)=>{calls.push([sql,params]);return {rows:[]};},'limit','auth','staff');
  const res={status(code){assert.equal(code,201);return this;},json(data){return data;}};
  assert.equal(routes['post/api/quizzes'][0],'limit');
  await routes['post/api/quizzes'][1]({body:{...quiz,status:'approved'}},res,assert.fail);
  assert.deepEqual(JSON.parse(calls[0][1][0]),quiz);
  await routes['get/api/quizzes'][0]({},res,assert.fail);
  assert.match(calls[1][0],/WHERE status='approved'/);
  for(const name of ['get/api/admin/quizzes','patch/api/admin/quizzes/:id'])
    assert.deepEqual(routes[name].slice(0,2),['auth','staff']);
});
