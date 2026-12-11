CREATE TABLE `page_drafts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`page_id` int NOT NULL,
	`lang` varchar(5) NOT NULL,
	`data` mediumtext NOT NULL,
	`hash` varchar(64) NOT NULL,
	`updated_at` datetime NOT NULL,
	`updated_by` int NOT NULL,
	CONSTRAINT `page_drafts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_page_draft` UNIQUE(`page_id`,`lang`)
);
--> statement-breakpoint
CREATE TABLE `page_versions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`page_id` int NOT NULL,
	`lang` varchar(5) NOT NULL,
	`data` mediumtext NOT NULL,
	`hash` varchar(64) NOT NULL,
	`published_at` datetime NOT NULL,
	`published_by` int NOT NULL,
	CONSTRAINT `page_versions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(80) NOT NULL,
	`title` varchar(200) NOT NULL,
	`created_by` int NOT NULL,
	`created_at` datetime NOT NULL,
	`updated_at` datetime NOT NULL,
	`updated_by` int NOT NULL,
	`locked_by` int,
	`locked_at` datetime,
	`deleted_at` datetime,
	CONSTRAINT `pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `pages_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE INDEX `idx_page_version` ON `page_versions` (`page_id`,`lang`,`id`);