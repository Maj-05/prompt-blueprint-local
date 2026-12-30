const {test} = require('node:test')
const assert = require('node:assert/strict')
const {parse,read,render,save} = require('./engine')
const doc = parse('{{x}} {{x}}{{y}}')
const values = new Map([['x','{{y}}$&'],['y','!']])
test('single pass and positions', () => {
  assert.deepEqual(doc.fields.get('x'),[1,7])
  assert.equal(render(doc,values).text,'{{y}}$& {{y}}$&!')
  assert.deepEqual(render(doc,new Map()).missing,['x','y'])
})
test('invalid syntax and protected keys', () => {
  for (const bad of ['{{}}','{{a.b}}','{{x()}}','{{ x }}','{{1x}}','{{constructor}}','{{__proto__}}','{{prototype}}','{{toString}}','{{a','}}','{{{x}}}'])
    assert.ok(parse(bad).errors.length,bad)
  for (const bad of ['null','{"template":"ok","values":{"__proto__":"x"}}','{"template":"ok","constructor":0}'])
    assert.throws(() => read(bad,true))
})
test('opt-in round trip', () => {
  assert.equal(read(save(doc,values,true),true).values.size,0)
  assert.deepEqual(read(save(doc,values,true,true),true).values,values)
  assert.equal(save(doc,values,false,true),doc.template)
})
test('limits', () => {
  assert.throws(() => parse('x'.repeat(20001)))
  assert.throws(() => parse('{{x}}'.repeat(513)))
  assert.throws(() => read(JSON.stringify({template:'{{x}}',values:{x:'x'.repeat(4001)}}),true))
  assert.throws(() => render(parse('{{x}}'.repeat(26)),new Map([['x','a'.repeat(4000)]])))
  const entries = Array.from({length:25},(_,i)=>['x'+i,'字'.repeat(4000)])
  assert.throws(() => save(parse(entries.map(([k])=>'{{'+k+'}}').join('')),new Map(entries),true,true))
})

const {collection,readCollection,saveCollection,limit} = require('./engine')
const sample = {name:'中文🌱',template:'字面 <b> $&\n{{title}}'}
test('collection round trip excludes values', () => {
  const items = [sample,{name:'  第二条 ',template:'测试'}]
  const json = saveCollection(items,values)
  assert.deepEqual(JSON.parse(json), {templates:[sample,{name:'第二条',template:'测试'}]})
  assert.deepEqual(readCollection(json),collection(items))
})
test('invalid import leaves prior library intact', () => {
  let current = [sample]
  for (const bad of [null,{},[],{...sample,name:' 中文🌱 '},{...sample,name:'constructor'},
    {...sample,name:'__proto__'},{...sample,name:'prototype'},{...sample,name:' '},
    {...sample,name:'a'.repeat(65)},{name:'b',template:'{{a()}}'},
    {name:'b',template:'ok',values:{}},{name:'b',template:'ok',['__proto__']:1}]) {
    assert.throws(() => { current = readCollection(JSON.stringify({templates:[sample,bad]})) })
  }
  for (const bad of ['{','null','{"templates":[],"__proto__":{}}'])
    assert.throws(() => { current = readCollection(bad) })
  assert.deepEqual(current,[sample])
})
test('collection count and UTF-8 byte boundaries', () => {
  const items = Array.from({length:32},(_,i)=>({...sample,name:String(i)}))
  assert.equal(collection(items).length,32)
  assert.throws(()=>collection([...items,sample]))
  assert.throws(()=>collection(items.map(item=>({...item,template:'中'.repeat(3000)}))))
  const text = '{"templates":[]}'.padEnd(limit)
  assert.deepEqual(readCollection(text),[])
  assert.throws(()=>readCollection(text+' '))
})

test('definitions share repeated names and report only missing values', () => {
  const {definitions} = require('./engine')
  const doc = parse('{{a}} {{b}} {{a}}')
  const values = new Map([['a','{{b}}'],['b','  \n']])
  assert.deepEqual(definitions(doc,values),[
    {name:'a',count:2,missing:false},{name:'b',count:1,missing:true}
  ])
  assert.deepEqual(render(doc,values),{text:'{{b}} {{b}} {{b}}',missing:['b']})
  assert.equal(definitions(doc).every(field => field.missing),true)
  assert.deepEqual(definitions(parse('中文')),[])
})
test('invalid single documents cannot replace drafts and legacy files still work', () => {
  assert.throws(()=>read('{{a()}}',false))
  assert.throws(()=>read('{"template":"{{constructor}}"}',true))
  const old = '{"templates":[{"name":"旧","template":"{{x}}"}]}'
  assert.equal(saveCollection(readCollection(old)),old)
  assert.equal(read('{"template":"{{x}}"}',true).values.size,0)
})
