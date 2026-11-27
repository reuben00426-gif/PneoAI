const express = require("express");
const auth = require("../middleware/auth");
const prisma = require("../prismaClient");
const asyncHandler = require("../middleware/asyncHandler");
const { hasEntitlement, getPlanConfig } = require("../services/subscription");
const { validateProfile, validateRecord, knowledgeReviewStatus, fail } = require("../services/businessValidation");
const { retrieveApprovedKnowledge } = require("../services/businessKnowledge");
const { answerBusinessQuestion } = require("../services/aiAutomationGenerator");
const { isSensitiveBusinessQuestion } = require("../services/businessAssistant");
const { AI_TEST_KIND, reserveAiTestAttempt, utcMonthStart } = require("../services/aiTestUsage");
const { aiLimiter } = require("../middleware/rateLimiter");
const router = express.Router();
// Express 4 does not catch rejected async route promises by itself.
for (const method of ["get", "post", "put", "patch", "delete", "use"]) {
  const register = router[method].bind(router);
  router[method] = (...args) => register(...args.map((arg) => typeof arg === "function" ? asyncHandler(arg) : arg));
}
router.use(auth);
router.use((req, res, next) => {
  if (!hasEntitlement(req.user, "training") || !hasEntitlement(req.user, "business_manager")) return res.status(403).json({ error: "Business Training and Manager require an active paid subscription. Upgrade to continue." });
  next();
});
const createWithinLimit = async (modelName, userId, data, limit, label) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const used = await tx[modelName].count({ where: { userId } });
        if (limit != null && used >= limit) {
          const error = new Error(`${label} limit reached (${limit}). Upgrade your plan to add more.`);
          error.statusCode = 403;
          throw error;
        }
        return tx[modelName].create({ data: { ...data, userId } });
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
};

router.get("/status", (req,res) => res.json({ automationBuilderMode: process.env.OPENAI_API_KEY ? "configured" : "mock", businessKnowledgeAssistant: process.env.OPENAI_API_KEY ? "configured_when_explicitly_enabled" : "mock_static_fallback", transcription: false, websiteImport: false, message: "OpenAI GPT is the configured AI provider. Configuration does not confirm provider availability; generated results identify live or mock mode. AI-assisted replies are opt-in and require approved knowledge." }));
router.get("/usage",async(req,res)=>{const userId=req.user.id;const plan=getPlanConfig(req.user);const end=req.user.expiresAt?new Date(req.user.expiresAt):new Date();const start=req.user.expiresAt?new Date(new Date(req.user.expiresAt).setMonth(new Date(req.user.expiresAt).getMonth()-1)):new Date(req.user.createdAt);const aiPeriodStart=utcMonthStart(new Date());const limits=plan.limits||{};const [knowledgeItems,customers,automations,automationExecutions,aiTests]=await Promise.all([prisma.knowledgeItem.count({where:{userId}}),prisma.customer.count({where:{userId}}),prisma.automation.count({where:{userId}}),prisma.executionJob.count({where:{userId,createdAt:{gte:start,lte:end}}}),prisma.aiUsageEvent.count({where:{userId,kind:AI_TEST_KIND,createdAt:{gte:aiPeriodStart}}})]);res.json({period:{start,end},aiTestPeriodStart:aiPeriodStart,resources:{knowledgeItems:{used:knowledgeItems,limit:limits.knowledgeItems??null,remaining:limits.knowledgeItems==null?null:Math.max(0,limits.knowledgeItems-knowledgeItems)},customers:{used:customers,limit:limits.customers??null,remaining:limits.customers==null?null:Math.max(0,limits.customers-customers)},automationExecutions:{used:automationExecutions,limit:limits.automationExecutions??null,remaining:limits.automationExecutions==null?null:Math.max(0,limits.automationExecutions-automationExecutions)},automations:{used:automations,limit:plan.automationLimit??null,remaining:plan.automationLimit==null?null:Math.max(0,plan.automationLimit-automations)},monthlyAiTests:{used:aiTests,limit:limits.monthlyAiTests??null,remaining:limits.monthlyAiTests==null?null:Math.max(0,limits.monthlyAiTests-aiTests)}},aiTokenUsage:"unavailable: provider token usage is not recorded",outboundMessageUsage:"unavailable: provider message usage is not recorded"})});
router.get("/profile", async (req,res) => res.json(await prisma.businessProfile.findUnique({where:{userId:req.user.id}})));
router.put("/profile", async (req,res) => {
  const data = validateProfile(req.body);
  return res.json(await prisma.businessProfile.upsert({where:{userId:req.user.id},create:{userId:req.user.id,data},update:{data}}));
});
router.get("/knowledge", async(req,res)=>res.json(await prisma.knowledgeItem.findMany({where:{userId:req.user.id},orderBy:{updatedAt:"desc"}})));
router.post("/knowledge/test",aiLimiter,async(req,res)=>{
 const question=req.body?.question;
 if(typeof question!=="string"||!question.trim()||question.length>2000)return res.status(400).json({error:"Enter a customer question up to 2,000 characters."});
 if(isSensitiveBusinessQuestion(question))return res.json({mode:"policy_escalation",answer:"This question needs a team member to review it.",escalate:true,sources:[]});
 const approvedKnowledge=await retrieveApprovedKnowledge(prisma,req.user.id,question);
 if(!approvedKnowledge.length)return res.json({mode:"insufficient_approved_knowledge",answer:"I couldn't find an approved business fact that answers this. Please have a team member review it.",escalate:true,sources:[]});
  if(process.env.OPENAI_API_KEY) await reserveAiTestAttempt(prisma,{userId:req.user.id,limit:getPlanConfig(req.user).limits?.monthlyAiTests});
 const profile=await prisma.businessProfile.findUnique({where:{userId:req.user.id},select:{data:true}});
 const result=await answerBusinessQuestion({question,approvedKnowledge,businessProfile:profile?.data||{}});
 return res.json({...result,sources:approvedKnowledge.map(({id,title,source})=>({id,title,source}))});
});
router.post("/knowledge", async(req,res)=>{
 const {title,content,source="typed"}=req.body||{};
 if(source!=="typed") return res.status(400).json({error:"Only typed knowledge can be added here; document and website ingestion are unavailable."});
 if(typeof title!=="string"||!title.trim()||typeof content!=="string"||!content.trim()||title.length>160||content.length>12000) return res.status(400).json({error:"Add a title and content (up to 12,000 characters)."});
 const limit=getPlanConfig(req.user).limits?.knowledgeItems;
 res.status(201).json(await createWithinLimit("knowledgeItem",req.user.id,{title:title.trim(),content:content.trim(),source},limit,"Knowledge"));
});
router.patch("/knowledge/:id", async(req,res)=>{
 const current=await prisma.knowledgeItem.findFirst({where:{id:req.params.id,userId:req.user.id}}); if(!current) return res.status(404).json({error:"Knowledge item not found"});
  const {title,content,status}=req.body||{}; const data={}; const contentChanged=content!==undefined;
 if(title!==undefined){if(typeof title!=="string"||!title.trim()||title.length>160)return res.status(400).json({error:"Invalid title"});data.title=title.trim()}
 if(content!==undefined){if(typeof content!=="string"||!content.trim()||content.length>12000)return res.status(400).json({error:"Invalid content"});data.content=content.trim();data.status="pending"}
  if(status!==undefined){if(!["pending","approved","rejected"].includes(status))return res.status(400).json({error:"Invalid review status"});data.status=status}
  if(contentChanged)data.status=knowledgeReviewStatus({contentChanged,requestedStatus:status});
 res.json(await prisma.knowledgeItem.update({where:{id:current.id},data}));
});
router.delete("/knowledge/:id", async(req,res)=>{const r=await prisma.knowledgeItem.deleteMany({where:{id:req.params.id,userId:req.user.id}});return r.count?res.status(204).end():res.status(404).json({error:"Knowledge item not found"})});

const configs={customers:{model:"customer"},leads:{model:"lead"},followups:{model:"followUp"},orders:{model:"businessOrder"}};
router.get("/overview",async(req,res)=>{const userId=req.user.id;const [customers,leads,followUps,orders]=await Promise.all([prisma.customer.count({where:{userId}}),prisma.lead.count({where:{userId}}),prisma.followUp.count({where:{userId,status:"pending"}}),prisma.businessOrder.findMany({where:{userId},select:{amount:true,currency:true,paymentStatus:true}})]);const paid=orders.filter(x=>x.paymentStatus==="verified_paid");const verifiedRevenueByCurrency=Object.fromEntries([...new Set(paid.map(x=>x.currency))].map(currency=>[currency,paid.filter(x=>x.currency===currency).reduce((sum,x)=>sum+x.amount,0)]));res.json({customers,leads,pendingFollowUps:followUps,orders:orders.length,verifiedRevenueByCurrency})});
for(const [path,cfg] of Object.entries(configs)){
 router.get(`/${path}`,async(req,res)=>{const limitRaw=req.query.limit??"50",offsetRaw=req.query.offset??"0";if(!/^\d+$/.test(String(limitRaw))||!/^\d+$/.test(String(offsetRaw)))fail("limit and offset must be non-negative integers");const limit=Math.min(100,Math.max(1,Number.parseInt(limitRaw,10)));const offset=Math.min(100000,Number.parseInt(offsetRaw,10));const search=String(req.query.search||"").trim();if(search.length>100)fail("search is limited to 100 characters");const searchable={customers:["name","phone","email","notes"],leads:["title","stage","notes"],followups:["title","status"],orders:["summary","status","paymentStatus","fulfillmentStatus"]}[path];const where={userId:req.user.id};if(search)where.OR=searchable.map(field=>({[field]:{contains:search,mode:"insensitive"}}));const rows=await prisma[cfg.model].findMany({where,orderBy:{createdAt:"desc"},take:limit,skip:offset});res.json(rows)});
router.post(`/${path}`,async(req,res)=>{const data=validateRecord(path,req.body);if(data.customerId){const c=await prisma.customer.findFirst({where:{id:data.customerId,userId:req.user.id},select:{id:true}});if(!c)fail("Customer not found")};if(path==="customers"&&data.phone){const existing=await prisma.customer.findFirst({where:{userId:req.user.id,phone:data.phone}});if(existing)return res.status(200).json(existing)}if(path==="customers"){const limit=getPlanConfig(req.user).limits?.customers;return res.status(201).json(await createWithinLimit(cfg.model,req.user.id,data,limit,"Customer"))}res.status(201).json(await prisma[cfg.model].create({data:{...data,userId:req.user.id}}))});
 router.patch(`/${path}/:id`,async(req,res)=>{const current=await prisma[cfg.model].findFirst({where:{id:req.params.id,userId:req.user.id},select:{id:true}});if(!current)return res.status(404).json({error:"Record not found"});const data=validateRecord(path,req.body,{partial:true});if(!Object.keys(data).length)fail("Provide fields to update");if(data.customerId){const c=await prisma.customer.findFirst({where:{id:data.customerId,userId:req.user.id},select:{id:true}});if(!c)fail("Customer not found")};const updated=await prisma[cfg.model].updateMany({where:{id:current.id,userId:req.user.id},data});if(!updated.count)return res.status(404).json({error:"Record not found"});res.json(await prisma[cfg.model].findFirst({where:{id:current.id,userId:req.user.id}}))});
 router.delete(`/${path}/:id`,async(req,res)=>{const deleted=await prisma[cfg.model].deleteMany({where:{id:req.params.id,userId:req.user.id}});if(!deleted.count)return res.status(404).json({error:"Record not found"});res.status(204).end()});
}
module.exports=router;
