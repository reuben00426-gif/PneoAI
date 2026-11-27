CREATE TABLE "SupportArticle" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "pageKey" TEXT,
  "explanation" TEXT NOT NULL,
  "steps" TEXT NOT NULL,
  "examples" TEXT,
  "troubleshooting" TEXT,
  "relatedTopics" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "published" BOOLEAN NOT NULL DEFAULT false,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupportArticle_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupportArticle_published_archivedAt_pageKey_idx" ON "SupportArticle"("published", "archivedAt", "pageKey");
CREATE INDEX "SupportArticle_topic_idx" ON "SupportArticle"("topic");

INSERT INTO "SupportArticle" ("id", "title", "topic", "pageKey", "explanation", "steps", "examples", "troubleshooting", "published", "updatedAt") VALUES
('support-start-dashboard', 'Getting started with your dashboard', 'Getting started', 'dashboard', 'The dashboard is your overview of automation activity and account usage.', '1. Open Dashboard from the sidebar. 2. Review recent activity and usage. 3. Use the sidebar to open Automations, Training Center, or Business Manager.', 'Start by creating an automation, then review its execution in Logs.', 'If data is missing, confirm you are signed in to the expected account and refresh the page.', true, CURRENT_TIMESTAMP),
('support-create-automation', 'Create and run an automation', 'Automations', 'automations', 'Automations connect a trigger to an action. Check the saved configuration before running it.', '1. Open Automations. 2. Choose the create option. 3. Select a supported trigger and action. 4. Save, then run a test and inspect Logs.', 'Use a manual trigger first when validating a new action.', 'If execution fails, open Logs and check the recorded status. External integrations may require their own configuration.', true, CURRENT_TIMESTAMP),
('support-ai-builder', 'Use the AI Builder safely', 'AI Builder', 'ai-automation', 'AI Builder can draft an automation from a description when the existing AI provider is configured. Review its result before saving.', '1. Open AI Builder. 2. Describe the task and desired trigger. 3. Review the draft carefully. 4. Save only after checking its trigger and action.', 'Describe one clear trigger and one intended action.', 'If AI is unavailable, check provider configuration or create the automation manually.', true, CURRENT_TIMESTAMP),
('support-training', 'Add and approve business knowledge', 'Training Center', 'training', 'Knowledge entries must be reviewed and approved before the customer-service assistant can use them.', '1. Open Training Center. 2. Add a concise title and factual content. 3. Review the entry. 4. Approve it only when accurate. Editing content returns it to pending review.', 'Use a product fact such as supported colors or delivery regions.', 'Pending or rejected entries are excluded from answers. Document upload and website import are not available.', true, CURRENT_TIMESTAMP),
('support-business-manager', 'Manage customers, leads and orders', 'Business Manager', 'business', 'Business Manager keeps customer, lead, follow-up and order records scoped to your account.', '1. Open Business Manager. 2. Select the section. 3. Add or edit a record. 4. Review payment status before treating an order as verified revenue.', 'Revenue totals include orders marked verified paid.', 'If a record is missing, confirm it belongs to the signed-in account and check the selected section.', true, CURRENT_TIMESTAMP),
('support-logs', 'Understand automation logs', 'Logs', 'logs', 'Logs show automation execution status and available failure details.', '1. Open Logs. 2. Find the relevant execution. 3. Review status and retry details. 4. Correct the automation configuration before trying again.', null, 'A queued job may take time to appear. Persistent errors may require checking server-side integration setup.', true, CURRENT_TIMESTAMP),
('support-whatsapp', 'Configure WhatsApp replies', 'WhatsApp', 'settings/whatsapp', 'WhatsApp requires Meta configuration. AI-assisted replies are a separate opt-in feature and use approved business knowledge.', '1. Open WhatsApp settings. 2. Configure the Meta values provided by your administrator. 3. Verify the callback. 4. Keep AI replies disabled until approved knowledge and provider configuration are ready.', 'The saved static reply remains the default unless AI assistance is explicitly enabled.', 'Voice transcription and document ingestion are not available. Check webhook setup and subscription entitlement if events are not accepted.', true, CURRENT_TIMESTAMP),
('support-plans', 'Plans and checkout availability', 'Plans', 'pricing', 'PneoFlow has Basic and Plus plans. Plan features and limits are shown on Pricing. Checkout is unavailable until the release gates are approved and enabled.', '1. Open Pricing. 2. Compare the Basic and Plus plan details. 3. Checkout will become available only after PneoFlow enables an approved payment option.', null, 'Current configured limits are provisional. Do not retry checkout while the page reports it unavailable.', true, CURRENT_TIMESTAMP);
