/* DynamicHistory — MIT, original copyright (c) 2017 Andy Bao. */
(function(root) {
  "use strict";
  const DH = root.DH || require("./shared.js");
  const lines = value => [...new Set(value.split(/\r\n|\r|\n/).map(s=>s.trim()).filter(Boolean))];
  function webURL(value) {
    try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url : null; }
    catch (_) { return null; }
  }
  const host = url => url.hostname.toLowerCase().replace(/\.$/,"");
  function literalHost(rule) {
    const url = webURL("https://"+rule);
    if (!url || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash ||
        /[\s/@?#]/.test(rule)) throw new Error("Enter an exact hostname (no URL, port or path)");
    // Explicit ports (including default ports) are not hostnames.
    if (!rule.startsWith("[") && rule.includes(":")) throw new Error("Enter a hostname without a port");
    return host(url);
  }
  function regex(rule) {
    // Support both literal /pattern/flags and raw patterns.
    let source = rule, flags = "";
    if (rule.startsWith("/")) {
      const end = rule.lastIndexOf("/");
      if (end > 0) { source = rule.slice(1,end); flags = rule.slice(end+1); }
    }
    if (source.length > 500) throw new Error("Pattern exceeds 500 characters");
    // Reject common pathological nested quantifiers. RegExp is still advanced
    // functionality; large page input is bounded for performance.
    if (/\([^)]*[+*][^)]*\)[+*{]/.test(source)) throw new Error("Nested repetition is not supported");
    const re = new RegExp(source,flags);
    return value => { re.lastIndex=0; return re.test(value); };
  }
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const wordChar = /[\p{L}\p{N}\p{M}_]/u;
  const spaced = s => s.normalize("NFC").replace(/\s+/gu," ").trim();
  function keyword(rule, options) {
    const value = spaced(rule);
    if (!value) throw new Error("Empty keyword");
    let pattern = escape(value);
    if (options.wholeWords) {
      if (wordChar.test([...value][0])) pattern = "(?<![\\p{L}\\p{N}\\p{M}_])"+pattern;
      if (wordChar.test([...value].at(-1))) pattern += "(?![\\p{L}\\p{N}\\p{M}_])";
    }
    const re = new RegExp(pattern,options.caseSensitive?"u":"iu");
    return text => re.test(text);
  }
  function compile(settings) {
    const options = DH.normalize(settings), errors=[];
    const groups = {};
    for (const [key, useRegex] of [["safeDomains",options.doRegexSafeDomains],["dangerDomains",options.doRegexDangerDomains],["badWords",options.doRegexDangerKeywords]]) {
      groups[key] = [];
      for (const rule of lines(options[key])) {
        try {
          let test;
          if (useRegex) test = regex(rule);
          else if (key === "badWords") test = keyword(rule,options);
          else if (options.doCheckEntireUrl) {
            const url = webURL(rule); if (!url) throw new Error("Enter a complete HTTP(S) URL");
            test = value => value === url.href;
          } else {
            const domain = literalHost(rule); test = value => value === domain;
          }
          groups[key].push({rule,test});
        } catch(error) { errors.push({field:key,rule,message:error.message}); }
      }
    }
    return {options,errors,groups};
  }
  function evaluate(compiled, rawUrl, text) {
    const result = (status,reason,target="") => ({status,reason,target});
    const url=webURL(rawUrl);
    if (!url) return result("unsupported","Only HTTP and HTTPS pages are supported.");
    if (compiled.errors.length) return result("error","A rule is invalid. No history will be removed.");
    const {options,groups}=compiled;
    const target=options.doCheckEntireUrl?url.href:host(url);
    let found=groups.safeDomains.find(r=>r.test(target));
    if (found) return result("safe","Excluded by a safe-domain rule.",found.rule);
    found=groups.dangerDomains.find(r=>r.test(target));
    if (found) return result("matched","Matched a domain rule.",found.rule);
    if (typeof text === "string") {
      // Normalize visible text once; retain raw HTML/regex semantics.
      if (groups.badWords.length && text.length>200000) return result("error","Page text exceeds the safe scan limit; no keyword removal was applied.");
      const source=options.scanAll?text:spaced(text);
      found=groups.badWords.find(r=>r.test(options.doRegexDangerKeywords?text:source));
      if (found) return result("matched","Matched a keyword rule.",found.rule);
    }
    return result("safe","No rule matched this page.");
  }
  async function evaluateAsync(compiled, url, text) {
    const o=compiled.options;
    if (compiled.errors.length || !(o.doRegexSafeDomains || o.doRegexDangerDomains || o.doRegexDangerKeywords) || typeof Worker!=="function") return evaluate(compiled,url,text);
    // User regexes execute off the UI/background thread. A timeout fails
    // closed instead of hanging Firefox or deleting history on a guess.
    return new Promise(resolve=>{
      let worker, timer;
      const finish=result=>{clearTimeout(timer);worker?.terminate();resolve(result);};
      const failure=()=>finish({status:"error",reason:"A regular expression could not be evaluated safely. Review your rules.",target:""});
      try {
        worker=new Worker("matcher-worker.js");
        worker.onmessage=event=>finish(event.data);
        worker.onerror=failure;
        timer=setTimeout(failure,1200);
        worker.postMessage({options:o,url,text});
      } catch (_) { failure(); }
    });
  }
  const api={compile,evaluate,evaluateAsync,webURL,lines};
  root.DHMatcher=api;
  if(typeof module==="object"&&module.exports) module.exports=api;
})(globalThis);


