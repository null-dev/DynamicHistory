/* DynamicHistory — MIT */
"use strict";
const $=id=>document.getElementById(id);
const names={removed:"History removed",safe:"No matching rule",preview:"Rule matched · preview",pending:"Waiting for page",unsupported:"Page not supported",error:"Unable to apply rules",stale:"Waiting for page"};
function render(data){
  const opts=data.options||DH.DEFAULTS;
  DH.applyTheme(opts.theme);
  $("mode-label").textContent=opts.mode==="automatic"?"Automatic rules":"Preview mode";
  $("status-card").dataset.status=data.status;
  $("status").textContent=names[data.status]||"Checking page";
  $("reason").textContent=data.reason||"";
  $("target").textContent=data.target||"";$("target").hidden=!data.target;
}
async function update(){
  try{render(await browser.runtime.sendMessage({type:"status"}));}catch(_){render({status:"error",reason:"The background page is unavailable."});}
}
$("options").addEventListener("click",()=>browser.runtime.openOptionsPage());
browser.runtime.onMessage.addListener(msg=>{if(msg?.type==="statusChanged")update();});
browser.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes[DH.KEY])update();});
update();

