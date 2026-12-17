export const METRICS_KEY='mb_optional_metrics_v1';
export const METRICS_EVENT='mb:metrics-preference';
export function metricsAllowed(storage,signals={}) {
  if(signals.doNotTrack==='1'||signals.globalPrivacyControl===true)return false;
  try{return storage?.getItem(METRICS_KEY)==='accepted';}catch{return false;}
}
export function saveMetricsPreference(value) {
  const accepted=value===true;
  try{localStorage.setItem(METRICS_KEY,accepted?'accepted':'rejected');}catch{/* No persistent consent means metrics remain off. */}
  window.dispatchEvent(new CustomEvent(METRICS_EVENT,{detail:{accepted}}));
}

export const AD_BILLING_KEY='mb_ad_measurement_v1';
export const AD_BILLING_EVENT='mb:ad-measurement-preference';
export function adMeasurementAllowed(storage,signals={}) {
  if(!metricsAllowed(storage,signals))return false;
  try{return storage?.getItem(AD_BILLING_KEY)==='accepted';}catch{return false;}
}
export function saveAdMeasurementPreference(value) {
  try{localStorage.setItem(AD_BILLING_KEY,value===true?'accepted':'rejected');}catch{/* Disabled without storage. */}
  window.dispatchEvent(new CustomEvent(AD_BILLING_EVENT));
}
