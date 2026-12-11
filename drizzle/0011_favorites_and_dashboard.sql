CREATE TABLE `dashboard_layouts` (
	`user_id` int NOT NULL,
	`layout` text NOT NULL,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `dashboard_layouts_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`kind` varchar(10) NOT NULL,
	`ref` varchar(40) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL,
	CONSTRAINT `favorites_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_favorite` UNIQUE(`user_id`,`kind`,`ref`)
);
