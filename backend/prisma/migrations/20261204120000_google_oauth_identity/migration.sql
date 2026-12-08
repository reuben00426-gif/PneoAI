-- Add a nullable unique Google OpenID Connect subject. Existing password-only
-- accounts remain unchanged; multiple NULL values are valid in PostgreSQL.
ALTER TABLE "User" ADD COLUMN "googleSubject" TEXT;

CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
