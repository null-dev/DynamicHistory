/* DynamicHistory — MIT */
"use strict";
importScripts("shared.js","matcher.js");
self.onmessage=event=>{
  const {options,url,text}=event.data;
  self.postMessage(DHMatcher.evaluate(DHMatcher.compile(options),url,text));
};
