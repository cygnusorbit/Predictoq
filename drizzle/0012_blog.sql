ALTER TABLE `pages` ADD `category` varchar(40) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `pages` ADD `excerpt` varchar(300) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `pages` ADD `first_published_at` datetime;--> statement-breakpoint
UPDATE `pages` SET `first_published_at` = (SELECT MIN(`v`.`published_at`) FROM `page_versions` `v` WHERE `v`.`page_id` = `pages`.`id` AND `v`.`lang` = 'en') WHERE `first_published_at` IS NULL;