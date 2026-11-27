const test=require("node:test");const assert=require("node:assert/strict");const http=require("node:http");const express=require("express");const jwt=require("jsonwebtoken");
require("dotenv").config();
process.env.JWT_SECRET="business-route-test-secret";
const prisma=require("../prismaClient");const router=require("./business");
const save=(obj,key,value)=>{const original=obj[key];obj[key]=value;return()=>{obj[key]=original}};

test("tenant-scoped direct reads, edits and deletes deny another tenant's IDs",async(t)=>{
 const cleanups=[];const seen=[];const userId="tenant-a";let currentPlan="BASIC";let customerCount=0;let knowledgeCount=0;
 cleanups.push(save(prisma,"$transaction",(callback)=>callback(prisma)));
 cleanups.push(save(prisma.user,"findUnique",async()=>({id:userId,email:"a@test.invalid",plan:currentPlan,subscriptionStatus:"active",expiresAt:new Date(Date.now()+86400000),createdAt:new Date()})));
 for(const modelName of ["customer","lead","followUp","businessOrder"]){const model=prisma[modelName];cleanups.push(save(model,"findMany",async(args)=>{seen.push([modelName,"list",args.where]);return []}));cleanups.push(save(model,"findFirst",async(args)=>{seen.push([modelName,"read-or-update",args.where]);return null}));cleanups.push(save(model,"deleteMany",async(args)=>{seen.push([modelName,"delete",args.where]);return {count:0}}));cleanups.push(save(model,"updateMany",async(args)=>{seen.push([modelName,"update",args.where]);return {count:0}}));cleanups.push(save(model,"count",async(args)=>{seen.push([modelName,"count",args.where]);return modelName==="customer"?customerCount:0}));cleanups.push(save(model,"create",async(args)=>{seen.push([modelName,"create",args.data]);return {id:"created",...args.data}}));}
 for(const [modelName,method,fn] of [["knowledgeItem","findMany",async(args)=>{seen.push(["knowledgeItem","list",args.where]);return []}], ["knowledgeItem","findFirst",async(args)=>{seen.push(["knowledgeItem","read-or-update",args.where]);return null}], ["knowledgeItem","deleteMany",async(args)=>{seen.push(["knowledgeItem","delete",args.where]);return {count:0}}], ["businessProfile","findUnique",async(args)=>{seen.push(["businessProfile","read",args.where]);return null}]])cleanups.push(save(prisma[modelName],method,fn));
 cleanups.push(save(prisma.knowledgeItem,"count",async()=>knowledgeCount));cleanups.push(save(prisma.knowledgeItem,"create",async({data})=>({id:"knowledge-created",...data})));
 const app=express();app.use(express.json());app.use("/business",router);app.use((error,req,res,next)=>res.status(error.statusCode||500).json({error:error.message}));const server=http.createServer(app);await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(async()=>{server.close();for(const cleanup of cleanups.reverse())cleanup()});
 const token=jwt.sign({userId},process.env.JWT_SECRET);const base=`http://127.0.0.1:${server.address().port}/business`;const headers={Authorization:`Bearer ${token}`,"Content-Type":"application/json"};
 for(const [path,modelName] of [["customers","customer"],["leads","lead"],["followups","followUp"],["orders","businessOrder"]]){
  const list=await fetch(`${base}/${path}`,{headers});assert.equal(list.status,200);
  const read=await fetch(`${base}/${path}/tenant-b-record`,{headers});assert.equal(read.status,404);
  const update=await fetch(`${base}/${path}/tenant-b-record`,{method:"PATCH",headers,body:JSON.stringify({notes:"changed"})});assert.equal(update.status,404);
  const deletion=await fetch(`${base}/${path}/tenant-b-record`,{method:"DELETE",headers});assert.equal(deletion.status,404);
  for(const entry of seen.filter(x=>x[0]===modelName))assert.equal(entry[2].userId,userId);
 }
 const createCustomer=await fetch(`${base}/customers`,{method:"POST",headers,body:JSON.stringify({name:"Test",userId:"tenant-b"})});assert.equal(createCustomer.status,201);const created=seen.slice().reverse().find(x=>x[0]==="customer"&&x[1]==="create");assert.equal(created[2].userId,userId);
 customerCount=1000;const basicOver=await fetch(`${base}/customers`,{method:"POST",headers,body:JSON.stringify({name:"Basic over limit"})});assert.equal(basicOver.status,403);
 currentPlan="PLUS";customerCount=1000;const plusWithin=await fetch(`${base}/customers`,{method:"POST",headers,body:JSON.stringify({name:"Plus within allowance"})});assert.equal(plusWithin.status,201);
 customerCount=5000;const plusOver=await fetch(`${base}/customers`,{method:"POST",headers,body:JSON.stringify({name:"Plus over limit"})});assert.equal(plusOver.status,403);
 currentPlan="BASIC";knowledgeCount=100;const basicKnowledgeOver=await fetch(`${base}/knowledge`,{method:"POST",headers,body:JSON.stringify({title:"K",content:"Fact"})});assert.equal(basicKnowledgeOver.status,403);
 currentPlan="PLUS";knowledgeCount=100;const plusKnowledgeWithin=await fetch(`${base}/knowledge`,{method:"POST",headers,body:JSON.stringify({title:"K",content:"Fact"})});assert.equal(plusKnowledgeWithin.status,201);
 knowledgeCount=500;const plusKnowledgeOver=await fetch(`${base}/knowledge`,{method:"POST",headers,body:JSON.stringify({title:"K",content:"Fact"})});assert.equal(plusKnowledgeOver.status,403);
 const crossTenantRelation=await fetch(`${base}/leads`,{method:"POST",headers,body:JSON.stringify({title:"Lead",customerId:"tenant-b-customer"})});assert.equal(crossTenantRelation.status,400);assert.equal(seen.some(x=>x[0]==="lead"&&x[1]==="create"),false);
 for(const [path,method] of [["knowledge", "GET"],["knowledge/tenant-b-item","PATCH"],["knowledge/tenant-b-item","DELETE"],["profile","GET"]]){const response=await fetch(`${base}/${path}`,{method,headers,body:method==="PATCH"?JSON.stringify({status:"approved"}):undefined});assert.equal(response.status,method==="GET"?200:404)}
 for(const entry of seen.filter(x=>["knowledgeItem","businessProfile"].includes(x[0])))assert.equal(entry[2].userId,userId);
});
