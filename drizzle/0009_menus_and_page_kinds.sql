CREATE TABLE `menu_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`location` varchar(10) NOT NULL,
	`position` int NOT NULL,
	`label_en` varchar(60) NOT NULL,
	`label_th` varchar(60) NOT NULL DEFAULT '',
	`href` varchar(300) NOT NULL,
	`icon` varchar(10) NOT NULL DEFAULT 'none',
	`show_to` varchar(10) NOT NULL DEFAULT 'all',
	`updated_at` datetime NOT NULL,
	`updated_by` int NOT NULL,
	CONSTRAINT `menu_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `pages` ADD `kind` varchar(10) DEFAULT 'page' NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_menu_location` ON `menu_items` (`location`,`position`);