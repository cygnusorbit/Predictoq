CREATE TABLE `collector_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`collector` varchar(60) NOT NULL,
	`started_at` datetime NOT NULL,
	`finished_at` datetime,
	`status` varchar(20) NOT NULL,
	`rows_added` int NOT NULL DEFAULT 0,
	`message` text,
	CONSTRAINT `collector_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `data_flags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`series_id` int,
	`obs_date` date,
	`kind` varchar(30) NOT NULL,
	`detail` text,
	`created_at` datetime NOT NULL,
	CONSTRAINT `data_flags_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `observation_revisions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`observation_id` int NOT NULL,
	`old_value` decimal(18,6) NOT NULL,
	`new_value` decimal(18,6) NOT NULL,
	`seen_at` datetime NOT NULL,
	CONSTRAINT `observation_revisions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `observations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`series_id` int NOT NULL,
	`obs_date` date NOT NULL,
	`value` decimal(18,6) NOT NULL,
	`source_id` int NOT NULL,
	`collected_at` datetime NOT NULL,
	CONSTRAINT `observations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_obs` UNIQUE(`series_id`,`obs_date`,`source_id`)
);
--> statement-breakpoint
CREATE TABLE `series` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(60) NOT NULL,
	`name` varchar(200) NOT NULL,
	`unit` varchar(40) NOT NULL DEFAULT '',
	`market_timezone` varchar(60) NOT NULL DEFAULT 'UTC',
	`source_id` int NOT NULL,
	CONSTRAINT `series_id` PRIMARY KEY(`id`),
	CONSTRAINT `series_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `sources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(50) NOT NULL,
	`name` varchar(200) NOT NULL,
	`page_url` varchar(500) NOT NULL,
	`license` varchar(500) NOT NULL DEFAULT '',
	`schedule` varchar(200) NOT NULL DEFAULT '',
	`timezone` varchar(60) NOT NULL DEFAULT 'UTC',
	CONSTRAINT `sources_id` PRIMARY KEY(`id`),
	CONSTRAINT `sources_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE INDEX `idx_obs_collected` ON `observations` (`series_id`,`collected_at`);