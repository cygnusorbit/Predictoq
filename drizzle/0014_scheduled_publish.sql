ALTER TABLE `page_drafts` ADD `publish_at` datetime;--> statement-breakpoint
ALTER TABLE `page_drafts` ADD `publish_by` int;--> statement-breakpoint
ALTER TABLE `page_drafts` ADD `publish_hash` varchar(64);--> statement-breakpoint
ALTER TABLE `page_drafts` ADD `publish_accept` int DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_draft_publish_at` ON `page_drafts` (`publish_at`);