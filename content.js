/* DynamicHistory — MIT, original copyright (c) 2017 Andy Bao. */
(function(){
  "use strict";
  if (globalThis.__dhRunning) return;
  globalThis.__dhRunning=true;
  let options=DH.DEFAULTS, observer, timer, serial=0, previous=null, lastURL=location.href;
  let indicator, customStyle, ownPrefix="", originalTitle="", reviewOnly=false;
  const cleanup=()=>{
    if(indicator){indicator.remove();indicator=null;}
    if(customStyle){customStyle.remove();customStyle=null;}
    if(ownPrefix && document.title===ownPrefix+originalTitle) document.title=originalTitle;
    ownPrefix=""; originalTitle="";
  };
  function mark(result) {
    cleanup();
    if(result.status!=="removed") return;
    const opt=result.options||options;
    if(opt.doOutline && document.documentElement) {
      indicator=document.createElement("div");
      indicator.setAttribute("aria-hidden","true");
      indicator.style.cssText="all:initial!important;position:fixed!important;inset:0!important;box-sizing:border-box!important;pointer-events:none!important;z-index:2147483647!important;border:5px solid "+opt.outlineColor+"!important;";
      document.documentElement.appendChild(indicator);
    }
    if(opt.doPrefix && opt.prefixText) {
      ownPrefix=opt.prefixText;originalTitle=document.title;
      if(!originalTitle.startsWith(ownPrefix)) document.title=ownPrefix+originalTitle;
      else ownPrefix="";
    }
    if(opt.injectCss&&opt.cssCode) {
      customStyle=document.createElement("style");customStyle.textContent=opt.cssCode;
      document.documentElement.appendChild(customStyle);
    }
  }
  function snapshot(){
    if(!options.badWords.trim()) return "";
    const title=ownPrefix&&document.title===ownPrefix+originalTitle?originalTitle:document.title;
    if(options.scanAll) {
      const clone=document.documentElement.cloneNode(true);
      if(indicator&&indicator.parentNode===document.documentElement) {
        const index=[...document.documentElement.children].indexOf(indicator); clone.children[index]?.remove();
      }
      // Ignore owned decoration even in full-HTML mode.
      if(customStyle) {
        for(const style of clone.querySelectorAll("style")) if(style.textContent===customStyle.textContent) style.remove();
      }
      const node=clone.querySelector("title"); if(node) node.textContent=title;
      return clone.outerHTML.slice(0,200001);
    }
    return (title+"\n"+(document.body?.innerText||"")).slice(0,200001);
  }
  async function scan(force=false){
    if(location.href!==lastURL) {
      lastURL=location.href; previous=null; reviewOnly=false; cleanup();
    }
    const url=location.href, text=snapshot();
    if(!force&&previous&&previous.url===url&&previous.text===text) return;
    previous={url,text}; const mine=++serial;
    try {
      const result=await browser.runtime.sendMessage({type:"evaluate",url,text,reviewOnly});
      if(mine===serial&&location.href===url&&result&&result.status!=="stale") mark(result);
      else if(mine===serial&&location.href===url&&result?.status==="stale") {
        previous=null; schedule();
      }
    } catch (_) { if(mine===serial) cleanup(); }
  }
  function schedule(){
    if(timer!==undefined) return;
    timer=setTimeout(()=>{timer=undefined;scan();},600);
  }
  function observe() {
    observer?.disconnect();
    if(options.continuousMatching && options.badWords.trim() && document.documentElement) {
      observer=new MutationObserver(schedule);
      observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden","class","style"]});
    }
  }
  async function start(){
    try{options=await browser.runtime.sendMessage({type:"settings"});}catch(_){return;}
    observe(); await scan(true);
  }
  browser.runtime.onMessage.addListener(msg=>{
    if(msg?.type==="navigation") {
      cleanup(); previous=null; scan(true);
    }
  });
  browser.storage.onChanged.addListener((changes,area)=>{
    if(area!=="local"||!changes[DH.KEY])return;
    serial++;options=DH.normalize(changes[DH.KEY].newValue);
    reviewOnly=true;cleanup();previous=null;observe();scan(true);
  });
  addEventListener("pageshow",event=>{if(event.persisted){previous=null;scan(true);}});
  start();
})();


