ALTER TABLE "ExecutionJob" ADD COLUMN "webhookEventId" TEXT;
CREATE UNIQUE INDEX "ExecutionJob_automationId_webhookEventId_key" ON "ExecutionJob"("automationId", "webhookEventId");
