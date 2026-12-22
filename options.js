/* DynamicHistory — MIT, original copyright (c) 2017 Andy Bao. */
"use strict";
const $=id=>document.getElementById(id);
const keys=Object.keys(DH.DEFAULTS);
let saved=null, dirty=false;
function readForm(){
  const result={};
  for(const key of keys){
    const field=$(key);
    result[key]=field.type==="checkbox"?field.checked:field.value;
  }
  return DH.normalize(result);
}
function writeForm(settings){
  for(const key of keys){const field=$(key);if(field.type==="checkbox")field.checked=settings[key];else field.value=settings[key];}
  refresh();
}
function refresh(){
  const value=readForm(), compiled=DHMatcher.compile(value);
  DH.applyTheme(value.theme);
  for(const [toggle,fields] of [["doOutline",["outlineColor"]],["doPrefix",["prefixText"]],["doBadge",["badgeText","badgeColor"]],["injectCss",["cssCode"]]])for(const id of fields)$(id).disabled=!value[toggle];
  $("wholeWords").disabled=value.doRegexDangerKeywords;
  $("caseSensitive").disabled=value.doRegexDangerKeywords;
  $("outline-demo").style.borderColor=value.doOutline?value.outlineColor:"transparent";
  $("rule-count").textContent=["safeDomains","dangerDomains","badWords"].reduce((n,k)=>n+DHMatcher.lines(value[k]).length,0)+" rules";
  const errors=$("errors");errors.hidden=!compiled.errors.length;
  errors.textContent=compiled.errors.map(e=>e.field+": "+e.rule+" — "+e.message).join("\n");
  dirty=saved!==null&&JSON.stringify(saved)!==JSON.stringify(value);
  $("save").disabled=!dirty||!!compiled.errors.length;
  $("save-status").textContent=compiled.errors.length?"Rules need attention":dirty?"Unsaved changes":"Settings saved";
  $("save-detail").textContent=dirty?"Save to apply changes.":"Your settings are stored on this profile.";
  return compiled;
}
async function confirmAction(title,message){
  $("confirm-title").textContent=title;$("confirm-text").textContent=message;
  const dialog=$("confirm-dialog");
  return new Promise(resolve=>{
    dialog.addEventListener("close",()=>resolve(dialog.returnValue==="confirm"),{once:true});
    dialog.returnValue="cancel";dialog.showModal();
  });
}
async function apply(){
  const result=refresh();if(result.errors.length||!dirty)return;
  const value=result.options;
  if(value.mode==="automatic"&&saved?.mode!=="automatic"){
    if(!await confirmAction("Apply automatic removal?","Matching URLs may lose all of their recorded visits. Test your rules first. Existing open pages will be previewed until their next navigation."))return;
  }
  $("save").disabled=true;
  try{saved=await DH.saveSettings(value);refresh();}catch(_){$("save-status").textContent="Unable to save settings";$("save-detail").textContent="Try again; your changes remain in this form.";$("save").disabled=false;}
}
for(const key of keys)$(key).addEventListener("input",refresh);
$("save").addEventListener("click",apply);
document.addEventListener("keydown",event=>{if((event.ctrlKey||event.metaKey)&&event.key==="s"){event.preventDefault();apply();}});
addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}});
$("test").addEventListener("click",async()=>{
  const result=await DHMatcher.evaluateAsync(refresh(),$("test-url").value,$("test-text").value);
  const box=$("test-result");box.hidden=false;box.dataset.status=result.status;
  box.textContent=result.reason+(result.target?"\nRule: "+result.target:"")+"\nNo history was changed.";
});
$("backup").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify(readForm(),null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="DynamicHistory-settings-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("restore").addEventListener("click",()=>{$("file-input").value="";$("file-input").click();});
$("file-input").addEventListener("change",async()=>{
  const file=$("file-input").files[0];if(!file)return;
  try{
    if(file.size>1024*1024)throw Error("Backup exceeds 1 MB");
    const value=JSON.parse(await file.text());
    if(!value||typeof value!=="object"||Array.isArray(value)||!keys.some(k=>Object.hasOwn(value,k)))throw Error("Not a DynamicHistory settings backup");
    const imported=DH.normalize({...value,mode:"preview"});
    writeForm(imported);
    $("save-status").textContent="Imported into form";$("save-detail").textContent="Review and save to apply. Preview mode is enabled.";
  }catch(error){$("save-status").textContent="Import failed";$("save-detail").textContent=error.message;}
});
$("reset").addEventListener("click",async()=>{
  if(!await confirmAction("Reset settings?","Replace the form with default settings? Nothing changes until you save."))return;
  writeForm(DH.DEFAULTS);
});
async function init(){
  try {
    saved=await DH.getSettings();
    writeForm(saved);
  } catch (_) {
    $("save-status").textContent="Unable to load settings";$("save-detail").textContent="Reload this page before editing.";
  }
}
init();


