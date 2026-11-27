const fail = (message) => { const error = new Error(message); error.statusCode = 400; throw error; };
const text = (value, field, max, { required = false } = {}) => {
  if (value === undefined) { if (required) fail(`${field} is required`); return undefined; }
  if (typeof value !== "string" || (required && !value.trim()) || value.length > max) fail(`${field} must be text with a maximum of ${max} characters`);
  return value.trim();
};
const profileFields = { businessName:160, industry:120, offerings:12000, prices:6000, hours:3000, serviceArea:3000, policies:6000, tone:1000, faqs:10000, escalationRules:4000 };
const validateProfile = (input) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Profile must be an object");
  const out = {};
  for (const [key,max] of Object.entries(profileFields)) if (input[key] !== undefined) out[key] = text(input[key], key, max);
  if (input.aiAssistedReplies !== undefined) {
    if (typeof input.aiAssistedReplies !== "boolean") fail("aiAssistedReplies must be true or false");
    out.aiAssistedReplies = input.aiAssistedReplies;
  }
  if (!Object.keys(out).length) fail("Provide at least one supported business profile field");
  return out;
};
const knowledgeReviewStatus = ({ contentChanged, requestedStatus }) => contentChanged ? "pending" : requestedStatus;
const validateRecord = (kind, input, { partial = false } = {}) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Record must be an object");
  const allowed = {
    customers: { name: [160,"text",true], phone:[32,"phone"], email:[254,"email"], notes:[4000,"text"] },
    leads: { title:[200,"text",true], stage:[30,"enum",false,["new","contacted","qualified","won","lost"]], notes:[4000,"text"], customerId:[36,"id"] },
    followups: { title:[200,"text",true], status:[20,"enum",false,["pending","completed","cancelled"]], dueAt:[40,"date"], customerId:[36,"id"] },
    orders: { summary:[2000,"text",true], amount:[1,"amount",true], currency:[3,"enum",false,["NGN","USD"]], status:[20,"enum",false,["recorded","cancelled"]], paymentStatus:[20,"enum",false,["unpaid","pending","failed"]], fulfillmentStatus:[20,"enum",false,["pending","processing","fulfilled","cancelled"]], customerId:[36,"id"] },
  }[kind];
  if (!allowed) fail("Unsupported record type");
  const out={};
  for (const [key,[max,type,required,choices]] of Object.entries(allowed)) {
    if (input[key] === undefined) { if (required && !partial) fail(`${key} is required`); continue; }
    const v=input[key];
    if(type==="text")out[key]=text(v,key,max,{required});
    else if(type==="enum"){if(!choices.includes(v))fail(`Invalid ${key}`);out[key]=v;}
    else if(type==="amount"){if(!Number.isSafeInteger(v)||v<0)fail("amount must be a non-negative integer in minor currency units");out[key]=v;}
    else if(type==="date"){const d=new Date(v);if(typeof v!=="string"||Number.isNaN(d.getTime()))fail("dueAt must be a valid ISO date");out[key]=d;}
    else if(type==="id"){if(v!==null&&(typeof v!=="string"||v.length>max))fail(`Invalid ${key}`);out[key]=v;}
    else if(type==="phone"){if(v===null){out[key]=null;continue;}if(typeof v!=="string")fail("Invalid phone");const normalized=v.trim().replace(/[() .-]/g,"");if(!/^\+?[1-9]\d{7,14}$/.test(normalized))fail("Phone must include a country code and 8–15 digits");out[key]=normalized;}
    else if(type==="email"){if(v===null){out[key]=null;continue;}if(typeof v!=="string"||v.length>max||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()))fail("Invalid email");out[key]=v.trim().toLowerCase();}
  }
  return out;
};
module.exports={fail,validateProfile,validateRecord,knowledgeReviewStatus};
