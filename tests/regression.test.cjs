const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const DH=require('../shared.js');
const matcher=require('../matcher.js');
const at='https://example.com/article';
const check=(options,url=at,text='')=>matcher.evaluate(matcher.compile(options),url,text);
test('literal keywords match whole words, not unrelated substrings',()=>{
  assert.equal(check({badWords:'art'},at,'article cart partial').status,'safe');
  assert.equal(check({badWords:'art'},at,'An ART show').status,'matched');
  assert.equal(check({badWords:'art',caseSensitive:true},at,'ART').status,'safe');
  assert.equal(check({badWords:'art',wholeWords:false},at,'article').status,'matched');
});
test('trim blank lines, deduplicate, preserve phrases and Unicode',()=>{
  assert.equal(check({badWords:'\r\n  \r\n'},at,'anything').status,'safe');
  assert.equal(check({badWords:'urban art\r\n urban art '},at,'urban\nart').status,'matched');
  assert.equal(check({badWords:'café'},at,'un café').status,'matched');
  assert.equal(check({badWords:'café'},at,'caféteria').status,'safe');
  assert.equal(matcher.lines('a\r\na\n  b  ').length,2);
});
test('literal punctuation is not interpreted as regex',()=>{
  assert.equal(check({badWords:'a.b'},at,'aXb').status,'safe');
  assert.equal(check({badWords:'a.b'},at,'a.b').status,'matched');
});
test('exact hosts never match URLs containing a domain string',()=>{
  const o={dangerDomains:'EXAMPLE.com'};
  assert.equal(check(o,'https://example.com:8443/a').status,'matched');
  assert.equal(check(o,'https://example.com.evil.test/').status,'safe');
  assert.equal(check(o,'https://other.test/?next=example.com').status,'safe');
  assert.equal(check(o,'https://example.com@other.test/').status,'safe');
  assert.equal(check(o,'https://www.example.com/').status,'safe');
  assert.equal(check(o,'https://example.com./').status,'matched');
});
test('safe domains override both domain and keyword matches',()=>{
  assert.equal(check({dangerDomains:'example.com',safeDomains:'example.com',badWords:'art'},at,'art').status,'safe');
});
test('full URL literal requires an exact URL',()=>{
  const o={dangerDomains:at,doCheckEntireUrl:true};
  assert.equal(check(o,at).status,'matched');
  assert.equal(check(o,at+'?x=1').status,'safe');
  assert.equal(check({dangerDomains:'example.com',doCheckEntireUrl:true},at).status,'error');
});
test('regex global and sticky state reset for repeated tests',()=>{
  const c=matcher.compile({badWords:'/art/g',doRegexDangerKeywords:true});
  for(let i=0;i<5;i++) assert.equal(matcher.evaluate(c,at,'art').status,'matched');
  assert.equal(check({badWords:'/a\\/b/i',doRegexDangerKeywords:true},at,'A/b').status,'matched');
});
test('invalid rules fail closed, including invalid safe-domain exceptions',()=>{
  assert.equal(check({dangerDomains:'example.com',safeDomains:'[',doRegexSafeDomains:true}).status,'error');
  assert.equal(check({dangerDomains:'http://example.com'}).status,'error');
  assert.equal(check({badWords:'(a+)+$',doRegexDangerKeywords:true}).status,'error');
});
test('unsupported schemes and oversized keyword inputs are not removed',()=>{
  assert.equal(check({badWords:'art'},'about:config','art').status,'unsupported');
  assert.equal(check({badWords:'art'},at,'art'+'x'.repeat(200001)).status,'error');
});
function store(initial={}){
  const values={...initial};
  return {values,async get(keys){const result={};for(const k of typeof keys==='string'?[keys]:keys)if(Object.hasOwn(values,k))result[k]=values[k];return result;},async set(data){Object.assign(values,data);}};
}
test('migration uses existing local rules verbatim and never erases legacy data',async()=>{
  const local=store({badWords:' art\r\n example ',safeDomains:'example.org',jsCode:'legacy data'}), sync=store({badWords:'other'});
  const api={storage:{local,sync}};
  const first=await DH.ensureSettings(api);
  assert.equal(first.badWords,' art\r\n example ');assert.equal(first.mode,'preview');
  assert.equal(local.values.jsCode,'legacy data');assert.equal(local.values[DH.KEY].safeDomains,'example.org');
  assert.deepEqual(await DH.ensureSettings(api),first);
});
test('sync fallback and subsequent update preserve saved rules and unknown data',async()=>{
  const local=store(),sync=store({dangerDomains:'example.org'}),api={storage:{local,sync}};
  const first=await DH.ensureSettings(api);assert.equal(first.dangerDomains,'example.org');
  local.values[DH.KEY].futureOption='retain';
  await DH.saveSettings({...first,theme:'dark',safeDomains:'example.com'},api);
  const after=await DH.ensureSettings(api);
  assert.equal(after.dangerDomains,'example.org');assert.equal(after.safeDomains,'example.com');assert.equal(after.theme,'dark');assert.equal(local.values[DH.KEY].futureOption,'retain');
});
function bg(settings){
  const listeners={}, calls=[], api={};
  const on=name=>({addListener(fn){listeners[name]=fn;}});
  let url=at, reject=false;
  const local=store({[DH.KEY]:DH.normalize(settings)});
  const browser={storage:{local,onChanged:on('storage')},runtime:{onMessage:on('message'),onInstalled:on('install'),sendMessage:async()=>{},openOptionsPage:async()=>{}},tabs:{get:async()=>({id:1,url}),query:async()=>[{id:1,url}],onUpdated:on('updated'),onRemoved:on('removed'),sendMessage:async()=>{}},history:{deleteUrl:async data=>{if(reject)throw Error('failed');calls.push(data.url);}},browserAction:{setBadgeText:async data=>calls.push(['badge',data.text]),setBadgeBackgroundColor:async()=>{}}};
  const context={browser,DH:{...DH,ensureSettings:()=>DH.ensureSettings(browser)},DHMatcher:matcher,console};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../background.js'),'utf8'),context);
  const scan=(text='art',reviewOnly=false,requestURL=url,frameId=0)=>listeners.message({type:'evaluate',url:requestURL,text,reviewOnly},{tab:{id:1},url:requestURL,frameId});
  return {listeners,calls,scan,setURL:v=>url=v,setReject:v=>reject=v};
}
test('preview and safe matches are non-destructive',async()=>{
  const h=bg({badWords:'art'});assert.equal((await h.scan()).status,'preview');assert.equal((await h.scan('article')).status,'safe');assert.equal(h.calls.filter(x=>typeof x==='string').length,0);
});
test('existing automatic rules affect only exact current top-level URL; repeated scans do not re-delete',async()=>{
  const h=bg({badWords:'art',mode:'automatic'});
  assert.equal((await h.scan('article')).status,'safe');
  assert.equal((await h.scan('art',false,at,1)).status,'unsupported');
  assert.equal((await h.scan()).status,'removed');
  assert.equal((await h.scan()).status,'removed');
  assert.deepEqual(h.calls.filter(x=>typeof x==='string'),[at]);
});
test('stale navigation, settings preview, and failure never claim deletion',async()=>{
  const h=bg({badWords:'art',mode:'automatic'});h.setURL('https://another.example/');
  assert.equal((await h.scan('art',false,at)).status,'stale');
  assert.equal((await h.scan('art',true)).status,'preview');
  h.setReject(true);assert.equal((await h.scan()).status,'error');
  assert.equal(h.calls.filter(x=>typeof x==='string').length,0);
});
test('settings update keeps rules but clears stale badges and does not delete on reevaluation',async()=>{
  const h=bg({badWords:'art',mode:'automatic'});assert.equal((await h.scan()).status,'removed');
  h.listeners.storage({[DH.KEY]:{newValue:DH.normalize({badWords:'art',mode:'automatic',theme:'dark'})}},'local');
  assert.equal((await h.scan('art',true)).status,'preview');
  assert.equal(h.calls.filter(x=>typeof x==='string').length,1);
  assert.ok(h.calls.some(x=>Array.isArray(x)&&x[1]===''));
});
test('manifest resources and options fields are present and scripts parse',()=>{
  const root=path.join(__dirname,'..'), manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
  assert.equal(manifest.browser_specific_settings.gecko.id,'@dynamichistory');
  const options=fs.readFileSync(path.join(root,'options.html'),'utf8');
  for(const k of Object.keys(DH.DEFAULTS))assert.ok(options.includes('id="'+k+'"'),k);
  const scripts=[...manifest.background.scripts,...manifest.content_scripts.flatMap(c=>c.js),'options.js','popup.js','matcher-worker.js'];
  for(const file of scripts)new vm.Script(fs.readFileSync(path.join(root,file),'utf8'),{filename:file});
  for(const file of [...Object.values(manifest.icons),manifest.options_ui.page,manifest.browser_action.default_popup,'ui.css'])assert.ok(fs.existsSync(path.join(root,file)),file);
});
