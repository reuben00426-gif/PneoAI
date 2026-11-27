ALTER TABLE "FollowUp" ADD COLUMN "sourceEventId" TEXT;
CREATE UNIQUE INDEX "FollowUp_userId_sourceEventId_key" ON "FollowUp"("userId", "sourceEventId");
