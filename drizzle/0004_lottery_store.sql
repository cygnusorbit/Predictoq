CREATE TABLE `lottery_draws` (
	`id` int AUTO_INCREMENT NOT NULL,
	`game_id` int NOT NULL,
	`draw_key` varchar(30) NOT NULL,
	`draw_date` date NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'verified',
	`details` mediumtext NOT NULL,
	`collected_at` datetime NOT NULL,
	CONSTRAINT `lottery_draws_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_lottery_draw` UNIQUE(`game_id`,`draw_key`)
);
--> statement-breakpoint
CREATE TABLE `lottery_games` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(30) NOT NULL,
	`country` varchar(2) NOT NULL,
	`name` varchar(100) NOT NULL,
	`timezone` varchar(60) NOT NULL,
	`source_name` varchar(200) NOT NULL,
	`source_url` varchar(500) NOT NULL,
	CONSTRAINT `lottery_games_id` PRIMARY KEY(`id`),
	CONSTRAINT `lottery_games_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lottery_pick_sets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`game_id` int NOT NULL,
	`target_date` date NOT NULL,
	`method` varchar(20) NOT NULL,
	`numbers` varchar(200) NOT NULL,
	`reason` text NOT NULL,
	`locked_at` datetime NOT NULL,
	`matched` int,
	`scored_at` datetime,
	CONSTRAINT `lottery_pick_sets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lottery_results` (
	`id` int AUTO_INCREMENT NOT NULL,
	`draw_id` int NOT NULL,
	`tier` varchar(20) NOT NULL,
	`position` int NOT NULL,
	`value` varchar(12) NOT NULL,
	`prize_amount` decimal(18,2),
	CONSTRAINT `lottery_results_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_lottery_result` UNIQUE(`draw_id`,`tier`,`position`)
);
--> statement-breakpoint
CREATE INDEX `idx_lottery_draw_date` ON `lottery_draws` (`game_id`,`draw_date`);--> statement-breakpoint
CREATE INDEX `idx_lottery_pick_target` ON `lottery_pick_sets` (`game_id`,`target_date`);--> statement-breakpoint
CREATE INDEX `idx_lottery_result_value` ON `lottery_results` (`tier`,`value`);