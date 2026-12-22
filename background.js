/* DynamicHistory — MIT, original copyright (c) 2017 Andy Bao. */
"use strict";
const states = new Map();
const removedByTab = new Map();
let revision=0;
let rulesReady=DH.ensureSettings().then(DHMatcher.compile);
const pending=new Map();

function notifyPopup(){ browser.runtime.sendMessage({type:"statusChanged"}).catch(()=>{}); }
function stateFor(tabId, result, url, rev) {
  const state={...result,url,revision:rev};
  states.set(tabId,state);
  const opt = state.options || DH.DEFAULTS;
  const marked=state.status==="removed";
  const label=marked&&opt.doBadge?opt.badgeText:"";
  Promise.all([
    browser.browserAction.setBadgeText({tabId,text:label}),
    browser.browserAction.setBadgeBackgroundColor({tabId,color:opt.badgeColor})
  ]).catch(()=>{});
  notifyPopup(); return state;
}
async function checkedPage(request,sender) {
  if (!sender.tab || sender.frameId!==0 || typeof request.url!=="string" || request.url!==sender.url) return {status:"unsupported",reason:"No current top-level page."};
  const tabId=sender.tab.id;
  const serial=(pending.get(tabId)||0)+1;
  pending.set(tabId,serial);
  const current=()=>pending.get(tabId)===serial;
  const rev=revision;
  const compiled=await rulesReady;
  const tab=await browser.tabs.get(tabId).catch(()=>null);
  if (!tab || tab.url!==request.url || !current() || revision!==rev) return {status:"stale"};
  const result=await DHMatcher.evaluateAsync(compiled,request.url,typeof request.text==="string"?request.text:null);
  if (!current() || revision!==rev) return {status:"stale"};
  const options=compiled.options;
  if (result.status==="matched") {
    // Never delete existing history merely because a setting has changed.
    if (options.mode!=="automatic" || request.reviewOnly) {
      result.status="preview";
      result.reason += " Preview only; history is unchanged.";
    } else {
      // deleteUrl affects all visits to the exact URL; never issue a broad
      // range or domain deletion. Re-check current URL and configuration.
      const latest=await browser.tabs.get(tabId).catch(()=>null);
      if (!latest || latest.url!==request.url || !current() || revision!==rev) return {status:"stale"};
      try {
        if(removedByTab.get(tabId)!==request.url) {
          await browser.history.deleteUrl({url:request.url});
          if(current()&&revision===rev) removedByTab.set(tabId,request.url);
        }
        result.status="removed";
        result.reason += " History removal completed.";
      } catch (_) {
        result.status="error";
        result.reason="Firefox could not remove this URL from history.";
      }
    }
  }
  if (!current() || revision!==rev) return {status:"stale"};
  return stateFor(tabId,{...result,options},request.url,rev);
}
browser.runtime.onMessage.addListener((request,sender)=>{
  if (!request || typeof request!=="object") return;
  if (request.type==="settings") return rulesReady.then(c=>c.options);
  if (request.type==="evaluate") return checkedPage(request,sender).catch(()=>({status:"error",reason:"Unable to evaluate this page."}));
  if (request.type==="status") {
    return browser.tabs.query({active:true,currentWindow:true}).then(async tabs=>{
      const tab=tabs[0], opt=(await rulesReady).options;
      if (!tab || !DHMatcher.webURL(tab.url)) return {status:"unsupported",reason:"Firefox internal or restricted page.",options:opt};
      const entry=states.get(tab.id);
      return entry&&entry.url===tab.url&&entry.revision===revision?entry:
        {status:"pending",reason:"Waiting for the current page scan. Reload if the page was open before installation.",options:opt};
    });
  }
});
async function clearTab(tabId) {
  pending.set(tabId,(pending.get(tabId)||0)+1);
  states.delete(tabId);
  removedByTab.delete(tabId);
  notifyPopup();
  await browser.browserAction.setBadgeText({tabId,text:""}).catch(()=>{});
}
browser.tabs.onUpdated.addListener((tabId,change)=>{
  if (change.status==="loading" || change.url) {
    clearTab(tabId);
    if (change.url) browser.tabs.sendMessage(tabId,{type:"navigation"}).catch(()=>{});
  }
});
browser.tabs.onRemoved.addListener(tabId=>{ pending.delete(tabId); states.delete(tabId); removedByTab.delete(tabId); });
browser.storage.onChanged.addListener((changes,area)=>{
  if(area!=="local"||!changes[DH.KEY]) return;
  revision++;
  rulesReady=Promise.resolve(DHMatcher.compile(changes[DH.KEY].newValue));
  for (const id of states.keys()) clearTab(id);
});
browser.runtime.onInstalled.addListener(async details=>{
  if(details.reason==="install") await browser.runtime.openOptionsPage().catch(()=>{});
});


